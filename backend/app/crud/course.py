import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.crud.language import CourseError, resolve_ref
from app.models.course import Course
from app.models.course_deletion import CourseDeletion
from app.models.language import Language
from app.schemas.language import CourseCreate, CourseUpdate, LangRef

MAX_HELPERS = 3
UNDO_SECONDS = 8


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def is_pending_deletion(db: Session, course_id: int) -> bool:
    return db.scalar(select(CourseDeletion.token).where(
        CourseDeletion.course_id == course_id, CourseDeletion.restored_at.is_(None))) is not None


def get_courses(db: Session) -> list[Course]:
    pending = select(CourseDeletion.course_id).where(CourseDeletion.restored_at.is_(None))
    return list(db.scalars(select(Course).where(Course.id.not_in(pending)).order_by(Course.order_index, Course.id)))


def get_course(db: Session, course_id: int) -> Course | None:
    return None if is_pending_deletion(db, course_id) else db.get(Course, course_id)


def _resolve_helpers(db: Session, refs: list[LangRef], exclude_ids: set[int]) -> list[Language]:
    helpers: list[Language] = []
    seen: set[int] = set()
    for ref in refs[:MAX_HELPERS]:
        lang = resolve_ref(db, ref)
        if lang.id in exclude_ids or lang.id in seen:
            continue
        seen.add(lang.id)
        helpers.append(lang)
    return helpers


def _next_course_order(db: Session) -> int:
    current = db.scalar(select(func.coalesce(func.max(Course.order_index), -1)))
    return (current if current is not None else -1) + 1


def _find_duplicate(
    db: Session, target_id: int, native_id: int, helper_ids: set[int], exclude_id: int | None = None
) -> Course | None:
    """Hedef+ana dili ayni olan kurslar arasinda yardimci dil seti de birebir
    ayni olani arar. Farkli ana ya da farkli yardimci dil seti duplicate sayilmaz."""
    candidates = db.scalars(
        select(Course).where(
            Course.target_language_id == target_id, Course.native_language_id == native_id
        )
    )
    for c in candidates:
        if exclude_id is not None and c.id == exclude_id:
            continue
        if {h.id for h in c.helper_languages} == helper_ids:
            return c
    return None


def create_course(db: Session, data: CourseCreate) -> Course:
    """Yeni kurs olusturur. Ayni hedef dil icin farkli ana/yardimci dillerle
    birden fazla kurs olabilir, ama hedef+ana+yardimci seti birebir ayni olan
    ikinci bir kurs reddedilir (anlamsiz tam tekrar)."""
    target = resolve_ref(db, data.target)
    native = resolve_ref(db, data.native)
    if target.id == native.id:
        raise CourseError("Target and native language cannot be the same")

    helpers = _resolve_helpers(db, data.helpers, exclude_ids={target.id, native.id})

    if _find_duplicate(db, target.id, native.id, {h.id for h in helpers}) is not None:
        raise CourseError(
            "A course with this exact target/native/helper combination already exists"
        )

    course = Course(
        target_language_id=target.id,
        native_language_id=native.id,
        order_index=_next_course_order(db),
        color=data.color,
    )
    db.add(course)
    db.flush()  # id lazim (helper_languages secondary insert icin)
    course.helper_languages = helpers
    db.commit()
    db.refresh(course)
    return course


def update_course(db: Session, course: Course, data: CourseUpdate) -> Course:
    if 'order_index' in data.model_fields_set:
        course.order_index = data.order_index
    db.commit()
    db.refresh(course)
    return course


def delete_course(db: Session, course: Course) -> None:
    from app.services.transient_practice import discard_course
    discard_course(db, course.id)
    db.delete(course)
    db.commit()


class DeletionUnavailable(ValueError):
    def __init__(self, status: int):
        self.status = status


def pending_deletions(db: Session) -> list[CourseDeletion]:
    return list(db.scalars(select(CourseDeletion).where(
        CourseDeletion.restored_at.is_(None), CourseDeletion.expires_at > utcnow()
    ).order_by(CourseDeletion.expires_at)))


def schedule_deletion(db: Session, course_id: int) -> CourseDeletion:
    row = db.scalar(select(CourseDeletion).where(
        CourseDeletion.course_id == course_id, CourseDeletion.restored_at.is_(None)))
    if row:
        if row.expires_at <= utcnow():
            raise DeletionUnavailable(410)
        return row
    course = db.get(Course, course_id)
    if course is None:
        raise DeletionUnavailable(404)
    row = CourseDeletion(token=secrets.token_urlsafe(32), course_id=course_id,
                         expires_at=utcnow() + timedelta(seconds=UNDO_SECONDS))
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        # Two tabs can confirm the same deletion before either sees the result.
        existing = db.scalar(select(CourseDeletion).where(
            CourseDeletion.course_id == course_id, CourseDeletion.restored_at.is_(None)))
        if existing is None:
            raise
        if existing.expires_at <= utcnow():
            raise DeletionUnavailable(410)
        return existing
    db.refresh(row)
    return row


def undo_deletion(db: Session, token: str) -> Course:
    now = utcnow()
    # The conditional update makes expiration and repeated undo requests unambiguous.
    cid = db.scalar(update(CourseDeletion).where(
        CourseDeletion.token == token, CourseDeletion.restored_at.is_(None),
        CourseDeletion.expires_at > now,
    ).values(restored_at=now).returning(CourseDeletion.course_id))
    if cid is None:
        row = db.get(CourseDeletion, token)
        if row is None:
            raise DeletionUnavailable(404)
        if row.restored_at is None:
            raise DeletionUnavailable(410)
        cid = row.course_id  # Idempotent replay after a response was lost.
    db.commit()
    course = db.get(Course, cid)
    if course is None:
        raise DeletionUnavailable(404)
    return course


def finalize_deletions(db: Session) -> None:
    now = utcnow()
    expired = list(db.scalars(select(CourseDeletion).where(
        CourseDeletion.restored_at.is_(None), CourseDeletion.expires_at <= now)))
    from app.services.transient_practice import discard_course
    for row in expired:
        course = db.get(Course, row.course_id)
        if course:
            discard_course(db, course.id)
            db.delete(course)
    # Successful undo receipts allow safe retries, then expire independently.
    for row in db.scalars(select(CourseDeletion).where(CourseDeletion.restored_at < now - timedelta(days=1))):
        db.delete(row)
    db.commit()
