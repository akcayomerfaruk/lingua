from datetime import date, datetime, timezone

from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session

from app.models.topic import Topic, TopicStatus
from app.schemas.topic import TopicCreate, TopicUpdate
from app.models.label import Label
from app.crud.practice import PracticeError


def get_topics(db: Session, course_id: int) -> list[Topic]:
    return list(
        db.scalars(
            select(Topic)
            .where(Topic.course_id == course_id)
            .order_by(Topic.order_index, Topic.id)
        )
    )


def get_topic(db: Session, topic_id: int) -> Topic | None:
    return db.get(Topic, topic_id)


def create_topic(db: Session, course_id: int, data: TopicCreate) -> Topic:
    if data.status not in (TopicStatus.new, TopicStatus.learning):
        raise PracticeError("complete_learning_first", 409)
    description = (data.description or '').strip()
    if not description:
        raise PracticeError('missing_description', 422)
    topic = Topic(course_id=course_id, description=description,
                  **data.model_dump(exclude={"label_ids", "description"}))
    topic.labels = _labels(db, course_id, data.label_ids)
    _sync_completed_at(topic)
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return topic


def update_topic(db: Session, topic: Topic, data: TopicUpdate) -> Topic:
    payload = data.model_dump(exclude_unset=True)
    if 'description' in payload:
        payload['description'] = (payload['description'] or '').strip()
        if not payload['description']:
            raise PracticeError('missing_description', 422)
    if any(k in payload and payload[k] != getattr(topic, k) for k in ('title', 'description', 'level')):
        from app.services.lesson_changes import invalidate
        invalidate(db, topic, data.study_progress)
    if data.status and data.status != topic.status and data.status not in (TopicStatus.new, TopicStatus.learning):
        raise PracticeError("complete_learning_first", 409)
    if data.status and data.status != topic.status:
        topic.review_stage = 0
        topic.next_review_date = None
    if (data.title is not None and data.title != topic.title) or (data.description is not None and data.description != topic.description):
        topic.lesson_json = None
    if data.label_ids is not None:
        topic.labels = _labels(db, topic.course_id, data.label_ids)
    for field, value in payload.items():
        if field not in ('label_ids', 'study_progress'):
            setattr(topic, field, value)
    _sync_completed_at(topic)
    db.commit()
    db.refresh(topic)
    return topic


def delete_topic(db: Session, topic: Topic) -> None:
    db.delete(topic)
    db.commit()


def _sync_completed_at(topic: Topic) -> None:
    """status 'done' olunca tarihi otomatik koy, 'done'dan cikinca temizle."""
    if topic.status == TopicStatus.learned:
        if topic.completed_at is None:
            topic.completed_at = datetime.now(timezone.utc)



def _labels(db, course_id, ids):
    rows = list(db.scalars(select(Label).where(Label.course_id == course_id, Label.scope == "topic", Label.id.in_(ids))))
    if {row.id for row in rows} != set(ids):
        raise PracticeError('invalid_selection')
    return rows


def page(db, course_id, page, page_size, search, mode, statuses=(), levels=(), label_ids=(), sort='term_asc', *, due_on: date | None = None):
    conditions = [Topic.course_id == course_id]
    if mode == 'review':
        conditions.extend((Topic.status == TopicStatus.reviewing, Topic.next_review_date <= (due_on or date.today())))
    elif mode:
        conditions.append(Topic.status.in_([TopicStatus.new, TopicStatus.learning]))
    if statuses:
        conditions.append(Topic.status.in_(statuses))
    if levels:
        conditions.append(Topic.level.in_(levels))
    if label_ids:
        conditions.append(Topic.labels.any(Label.id.in_(label_ids)))
    if search.strip():
        pattern = '%' + search.strip().replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
        conditions.append(or_(Topic.title.ilike(pattern, escape='\\'), Topic.description.ilike(pattern, escape='\\'), Topic.labels.any(Label.name.ilike(pattern, escape='\\'))))
    total = db.scalar(select(func.count()).select_from(Topic).where(*conditions)) or 0
    pages = max(1, (total + page_size - 1) // page_size)
    page = min(page, pages)
    ordering = {
        'created_asc': (Topic.created_at.asc(), Topic.id.asc()),
        'created_desc': (Topic.created_at.desc(), Topic.id.desc()),
        'term_asc': (Topic.title.asc(), Topic.id.asc()),
        'term_desc': (Topic.title.desc(), Topic.id.asc()),
        'level_asc': (Topic.level.is_(None), Topic.level.asc(), Topic.title.asc(), Topic.id.asc()),
        'level_desc': (Topic.level.is_(None), Topic.level.desc(), Topic.title.asc(), Topic.id.asc()),
    }[sort]
    items = list(db.scalars(select(Topic).where(*conditions).order_by(*ordering).offset((page-1)*page_size).limit(page_size)))
    return dict(items=items, total=total, page=page, total_pages=pages)


def counts(db, course_id):
    values = {status.value:0 for status in TopicStatus}
    for status, count in db.execute(select(Topic.status, func.count()).where(Topic.course_id == course_id).group_by(Topic.status)):
        values[status.value if hasattr(status, 'value') else status] = count
    return {'total':sum(values.values()), **values}
