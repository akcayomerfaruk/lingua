from datetime import date, datetime, timedelta, timezone

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, load_only, selectinload

from app.crud.label import create_label, get_labels
from app.models.course import Course
from app.models.label import Label
from app.models.review_event import ReviewEvent
from app.models.word import Word
from app.models.word_meaning import WordMeaning
from app.schemas.label import LabelCreate, LabelRead
from app.schemas.word import (
    LearningStatus,
    WordCreate,
    WordImportRequest,
    WordImportResult,
    WordImportRowError,
    WordSort,
    WordUpdate,
)

# Aralikli tekrar merdiveni (gun). Bir kelime baslatildiginda 1 gun sonra,
# sonra 3, 7, 14, 30 gun aralarla tekrar edilir; sonuncuyu gecince "ogrenildi".
INTERVALS = [1, 3, 7, 14, 30]


def _utc_now_naive() -> datetime:
    """SQLite DateTime alanlari icin UTC, timezone bilgisiz zaman damgasi."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _word_conditions(
    course_id: int,
    search: str | None = None,
    label_ids: list[int] | None = None,
    statuses: list[LearningStatus] | None = None,
    levels: list[str] | None = None,
    parts_of_speech: list[str] | None = None,
) -> list:
    conditions = [Word.course_id == course_id]
    if search:
        pattern = f"%{search}%"
        conditions.append(
            or_(
                Word.term.ilike(pattern),
                Word.meanings.any(WordMeaning.value.ilike(pattern)),
            )
        )
    if label_ids:
        conditions.append(Word.labels.any(Label.id.in_(label_ids)))
    if statuses:
        conditions.append(Word.learning_status.in_(statuses))
    if levels:
        conditions.append(Word.level.in_(levels))
    if parts_of_speech:
        conditions.append(Word.part_of_speech.in_(parts_of_speech))
    return conditions


def _word_order(sort: WordSort):
    level_rank = case(
        (Word.level == "A1", 1),
        (Word.level == "A2", 2),
        (Word.level == "B1", 3),
        (Word.level == "B2", 4),
        (Word.level == "C1", 5),
        (Word.level == "C2", 6),
        else_=999,
    )
    level_rank_desc = case(
        (Word.level == "A1", 1),
        (Word.level == "A2", 2),
        (Word.level == "B1", 3),
        (Word.level == "B2", 4),
        (Word.level == "C1", 5),
        (Word.level == "C2", 6),
        else_=-1,
    )
    orders = {
        "created_desc": (Word.created_at.desc(), Word.id.desc()),
        "created_asc": (Word.created_at.asc(), Word.id.asc()),
        "term_asc": (func.lower(Word.term).asc(), Word.id.asc()),
        "term_desc": (func.lower(Word.term).desc(), Word.id.desc()),
        "level_asc": (level_rank.asc(), func.lower(Word.term).asc(), Word.id.asc()),
        "level_desc": (level_rank_desc.desc(), func.lower(Word.term).asc(), Word.id.asc()),
    }
    return orders[sort]


def get_words(
    db: Session,
    course_id: int,
    search: str | None = None,
    label_ids: list[int] | None = None,
    statuses: list[LearningStatus] | None = None,
    levels: list[str] | None = None,
    parts_of_speech: list[str] | None = None,
) -> list[Word]:
    stmt = select(Word).where(
        *_word_conditions(
            course_id,
            search=search,
            label_ids=label_ids,
            statuses=statuses,
            levels=levels,
            parts_of_speech=parts_of_speech,
        )
    )
    stmt = stmt.order_by(Word.created_at.asc(), Word.id.asc())  # en eski altta, yeni en alta eklenir
    return list(db.scalars(stmt))


def get_word_page(
    db: Session,
    course_id: int,
    native_language_id: int,
    page: int,
    page_size: int,
    sort: WordSort,
    search: str | None = None,
    label_ids: list[int] | None = None,
    statuses: list[LearningStatus] | None = None,
    levels: list[str] | None = None,
    parts_of_speech: list[str] | None = None,
    due_only: bool = False,
    due_on: date | None = None,
) -> dict:
    """Yonetim listesi icin hafif, sunucu tarafinda siralanmis sayfa."""
    conditions = _word_conditions(
        course_id,
        search=search,
        label_ids=label_ids,
        statuses=statuses,
        levels=levels,
        parts_of_speech=parts_of_speech,
    )
    if due_only or due_on is not None:
        conditions.extend((Word.learning_status == "reviewing", Word.next_review_date <= (due_on or date.today())))
    total = db.scalar(select(func.count()).select_from(Word).where(*conditions)) or 0
    total_pages = (total + page_size - 1) // page_size if total else 0

    stmt = (
        select(Word)
        .where(*conditions)
        .options(
            load_only(
                Word.id,
                Word.term,
                Word.lexical_kind,
                Word.phonetic,
                Word.phonetic_native,
                Word.part_of_speech,
                Word.level,
                Word.learning_status,
                Word.next_review_date,
                Word.created_at,
            ),
            selectinload(Word.labels),
            selectinload(Word.meanings),
        )
        .order_by(*_word_order(sort))
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    words = list(db.scalars(stmt))
    items = []
    for word in words:
        primary = next(
            (m.value for m in word.meanings if m.language_id == native_language_id),
            None,
        )
        items.append(
            {
                "id": word.id,
                "term": word.term,
                "lexical_kind": word.lexical_kind,
                "primary_meaning": primary,
                "phonetic": word.phonetic,
                "phonetic_native": word.phonetic_native,
                "part_of_speech": word.part_of_speech,
                "level": word.level,
                "learning_status": word.learning_status,
                "next_review_date": word.next_review_date,
                "labels": sorted(word.labels, key=lambda label: (label.order_index, label.id)),
            }
        )
    return {
        "items": items,
        "page": page,
        "page_size": page_size,
        "total": total,
        "total_pages": total_pages,
    }


def get_word_counts(db: Session, course_id: int) -> dict:
    rows = db.execute(
        select(Word.learning_status, func.count(Word.id))
        .where(Word.course_id == course_id)
        .group_by(Word.learning_status)
    ).all()
    counts = {"new": 0, "learning": 0, "reviewing": 0, "learned": 0}
    for status, count in rows:
        if status in counts:
            counts[status] = count
    return {"total": sum(counts.values()), **counts}


def get_due_words(db: Session, course_id: int) -> list[Word]:
    """Bugun (ve gecmiste) tekrar vakti gelmis, ogrenilmis kelimeler.

    Tekrar programini 'learned' durumu tetikler: kelime ogrenildi isaretlenince
    1/3/7/14/30 gun aralarla burada cikar; merdiven bitince (next_review_date
    None) artik cikmaz ama 'learned' kalir.
    """
    stmt = (
        select(Word)
        .where(
            Word.course_id == course_id,
            Word.learning_status == "reviewing",
            Word.next_review_date.is_not(None),
            Word.next_review_date <= date.today(),
        )
        .order_by(Word.next_review_date.asc(), Word.id.asc())
    )
    return list(db.scalars(stmt))


def apply_learning_status(word: Word, status: LearningStatus) -> None:
    """Commit etmeden durum/SRS alanlarini birlikte degistirir."""
    if word.learning_status == status:
        return
    word.learning_status = status
    word.review_retry_anchor_date = None
    if status == "reviewing":
        word.review_stage = 0
        word.next_review_date = date.today() + timedelta(days=1)
        if word.learned_at is None:
            word.learned_at = _utc_now_naive()
        word.review_completed_at = None
    elif status == "learned":
        word.review_stage = len(INTERVALS)
        word.next_review_date = None
        word.review_completed_at = _utc_now_naive()
    else:
        word.review_stage = 0
        word.next_review_date = None
        word.review_completed_at = None
        # Historical first-learning time is retained even when starting again.


def set_learning_status(db: Session, word: Word, status: LearningStatus, *, legacy_compat=False) -> Word:
    """Durum dropdown'i: durumu degistirir ve aktif ogrenme oturumunu uzlastirir."""
    if status != word.learning_status and status in {'reviewing', 'learned'}:
        from app.crud.practice import PracticeError
        raise PracticeError('complete_learning_first', 409)
    if legacy_compat and word.learning_status == "learning" and status != "learning":
        from app.crud.learning_session import reconcile_word_leaving_learning

        reconcile_word_leaving_learning(db, word)
    if legacy_compat and word.learning_status == "reviewing" and status != "reviewing":
        from app.crud.review_session import reconcile_word_leaving_review

        reconcile_word_leaving_review(db, word)
    apply_learning_status(word, status)
    db.commit()
    db.refresh(word)
    return word


def review_word(db: Session, word: Word, result: str) -> Word:
    """'Bugun Tekrar': biliyordum -> bir basamak ilerle; unutmusum -> basa don.

    Kelime 'learned' kalir (tekrar edilen kelime ogrenilmis olandir). Merdiven
    sonuna gelince next_review_date None olur (pekisti, artik due degil).
    Her cagrida bir ReviewEvent loglanir (istatistik gecmisi).
    """
    today = date.today()
    if word.learning_status != 'reviewing' or not word.next_review_date or word.next_review_date > today:
        from app.crud.practice import PracticeError
        raise PracticeError('review_not_due', 409)
    if result == "known":
        new_stage = word.review_stage + 1
        if new_stage >= len(INTERVALS):
            word.review_stage = len(INTERVALS)
            word.next_review_date = None
        else:
            word.review_stage = new_stage
            word.next_review_date = today + timedelta(days=INTERVALS[new_stage])
    else:  # forgot -> merdiveni basa al, yine programda kal
        word.next_review_date = today + timedelta(days=1)

    word.learning_status = "learned" if word.review_stage >= len(INTERVALS) else "reviewing"
    if word.learning_status == "learned":
        word.review_completed_at = _utc_now_naive()
    if word.learned_at is None:
        word.learned_at = _utc_now_naive()

    db.add(
        ReviewEvent(word_id=word.id, course_id=word.course_id, result=result)
    )
    db.commit()
    db.refresh(word)
    return word


def add_label(db: Session, word: Word, label: Label) -> Word:
    if label not in word.labels:
        word.labels.append(label)
        db.commit()
        db.refresh(word)
    return word


def remove_label(db: Session, word: Word, label: Label) -> Word:
    if label in word.labels:
        word.labels.remove(label)
        db.commit()
        db.refresh(word)
    return word


def get_word(db: Session, word_id: int) -> Word | None:
    return db.get(Word, word_id)


def _meaning_rows(meanings: list[dict]) -> list[WordMeaning]:
    """Bos value'lari atlayarak WordMeaning satirlari uretir; ayni dil bir kez."""
    rows: list[WordMeaning] = []
    seen: set[int] = set()
    for m in meanings:
        value = (m.get("value") or "").strip()
        lang_id = m.get("language_id")
        if not value or lang_id is None or lang_id in seen:
            continue
        seen.add(lang_id)
        rows.append(WordMeaning(language_id=lang_id, value=value))
    return rows


def _validate_meanings(db, meanings):
    from app.models.language import Language
    from app.crud.practice import PracticeError
    ids = {m['language_id'] for m in meanings}
    existing = set(db.scalars(select(Language.id).where(Language.id.in_(ids))))
    if ids != existing:
        raise PracticeError('invalid_selection', 422)


def _validate_native_meaning(db, course_id, meanings):
    from app.crud.practice import PracticeError
    native_id = db.get(Course, course_id).native_language_id
    if not any(m['language_id'] == native_id and (m.get('value') or '').strip() for m in meanings):
        raise PracticeError('missing_meaning', 422)


def _word_labels(db: Session, course_id: int, ids: list[int]) -> list[Label]:
    from app.crud.practice import PracticeError
    labels = list(db.scalars(select(Label).where(
        Label.course_id == course_id, Label.scope == "word", Label.id.in_(ids)
    )))
    if {label.id for label in labels} != set(ids):
        raise PracticeError("invalid_selection", 422)
    return labels


def create_word(db: Session, course_id: int, data: WordCreate) -> Word:
    payload = data.model_dump()
    meanings = payload.pop("meanings", [])
    labels = _word_labels(db, course_id, payload.pop("label_ids", []))
    _validate_meanings(db, meanings)
    _validate_native_meaning(db, course_id, meanings)
    word = Word(course_id=course_id, **payload)
    word.meanings = _meaning_rows(meanings)
    word.labels = labels
    db.add(word)
    db.commit()
    db.refresh(word)
    return word


def update_word(db: Session, word: Word, data: WordUpdate, *, legacy_compat=False) -> Word:
    payload = data.model_dump(exclude_unset=True)
    labels = _word_labels(db, word.course_id, payload.pop("label_ids")) if "label_ids" in payload else None
    choice = payload.pop('study_progress', None)
    changed = any(k in payload and payload[k] != getattr(word, k) for k in ('term', 'level', 'part_of_speech', 'definition_target', 'example_sentence', 'example_translation'))
    if 'meanings' in payload:
        _validate_meanings(db, payload['meanings'])
        _validate_native_meaning(db, word.course_id, payload['meanings'])
        changed = changed or {m['language_id']: m.get('value') for m in payload['meanings']} != {m.language_id: m.value for m in word.meanings}
    if changed:
        from app.services.lesson_changes import invalidate
        invalidate(db, word, choice)
    meanings = payload.pop("meanings", None)
    if labels is not None:
        word.labels = labels
    for field, value in payload.items():
        setattr(word, field, value)
    if any(k in payload for k in ('phonetic', 'phonetic_native', 'pronunciation_note_native')):
        from app.services.lesson_changes import refresh_display
        refresh_display(db, word)
    if meanings is not None:
        # Gonderilen anlamlar mevcutlarin tamamiyla yerini alir. Once eskileri silip
        # flush ediyoruz; aksi halde ayni (word, language) icin INSERT eskisinin DELETE'i
        # oncesine dusup UNIQUE kisitini ihlal edebilir.
        word.meanings = []
        db.flush()
        word.meanings = _meaning_rows(meanings)
    if legacy_compat and (any(key in payload for key in {"term", "definition_target"}) or meanings is not None):
        from app.crud.learning_session import invalidate_word_attempts

        invalidate_word_attempts(db, word)
    db.commit()
    db.refresh(word)
    return word


def delete_word(db: Session, word: Word, *, legacy_compat=False) -> None:
    course_id = word.course_id
    if legacy_compat:
        from app.crud.learning_session import invalidate_word_attempts
        from app.crud.review_session import reconcile_word_leaving_review
        invalidate_word_attempts(db, word)
        reconcile_word_leaving_review(db, word)
    db.delete(word)
    db.flush()
    if legacy_compat:
        from app.crud.learning_session import reconcile_after_delete
        reconcile_after_delete(db, course_id)
    db.commit()


def _resolve_batch_label(
    db: Session, course_id: int, name: str | None, color: str | None
) -> Label | None:
    """Partinin etiketini bulur (case-insensitive isim) ya da yoksa olusturur."""
    name = (name or "").strip()
    if not name:
        return None
    existing = next(
        (l for l in get_labels(db, course_id) if l.name.strip().lower() == name.lower()),
        None,
    )
    if existing is not None:
        return existing
    return create_label(db, course_id, LabelCreate(name=name, color=color))


def import_words(db: Session, course_id: int, data: WordImportRequest) -> WordImportResult:
    """CSV'den toplu kelime ekler/gunceller. Satir hatalari diger satirlari durdurmaz
    (best-effort): gecerli satirlar islenir, hatali olanlar raporlanir."""
    label = _resolve_batch_label(db, course_id, data.label_name, data.label_color)

    created = 0
    replaced = 0
    errors: list[WordImportRowError] = []

    for idx, row in enumerate(data.rows, start=1):
        if not row.term.strip():
            errors.append(WordImportRowError(row=idx, message="Term is empty"))
            continue

        payload = row.model_dump(exclude={"action", "replace_word_id"})
        meanings = payload.pop("meanings", [])

        if row.action == "replace":
            if row.replace_word_id is None:
                errors.append(
                    WordImportRowError(row=idx, message="replace_word_id is required for replace")
                )
                continue
            word = get_word(db, row.replace_word_id)
            if word is None or word.course_id != course_id:
                errors.append(WordImportRowError(row=idx, message="Word to replace not found"))
                continue
            from app.services.lesson_changes import invalidate
            invalidate(db, word, data.study_progress)
            for field, value in payload.items():
                setattr(word, field, value)
            word.meanings = []
            db.flush()
            word.meanings = _meaning_rows(meanings)
            replaced += 1
        else:
            word = Word(course_id=course_id, **payload)
            word.meanings = _meaning_rows(meanings)
            db.add(word)
            created += 1

        if label is not None and label not in word.labels:
            word.labels.append(label)

    db.commit()
    if label is not None:
        db.refresh(label)
    label_read = LabelRead.model_validate(label) if label is not None else None
    return WordImportResult(created=created, replaced=replaced, errors=errors, label=label_read)
