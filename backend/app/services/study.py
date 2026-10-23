"""One completion transaction for word and topic state, schedule and activity."""
from datetime import date, datetime, timedelta, timezone
from sqlalchemy import select, or_
from sqlalchemy.dialects.sqlite import insert
from app.models.activity import StudyActivity, UserPreferences
from app.models.word import Word
from app.services.schedule import INTERVALS, advance


def record(db, *, key, course_id, kind, mode, entry_id=None, hints=0, mistakes=0, recall_correct=None, recall_attempts=None, occurred_at=None):
    from app.models.topic import Topic
    model = {'word': Word, 'topic': Topic}.get(kind)
    entry = db.get(model, entry_id) if model and entry_id is not None else None
    uid = entry.uid if entry and entry.course_id == course_id else None
    values = dict(event_key=key, course_id=course_id, kind=kind, mode=mode,
                  entry_id=entry_id, entry_uid=uid, hints=hints, mistakes=mistakes, recall_correct=recall_correct, recall_attempts=recall_attempts)
    if occurred_at is not None:
        values['occurred_at'] = occurred_at
    db.execute(insert(StudyActivity).values(**values).on_conflict_do_nothing(index_elements=['event_key']))


def complete(db, entry, lesson, run, *, retreat=False):
    today = date.today()
    is_word = isinstance(entry, Word)
    status = entry.learning_status if is_word else entry.status
    kind = 'word' if is_word else 'topic'
    mode = 'review' if status in ('reviewing', 'learned') else 'learn'
    if status not in ('reviewing', 'learned'):
        next_stage, due = 0, today + timedelta(days=INTERVALS[0])
    elif status == 'learned' or (entry.next_review_date and entry.next_review_date > today):
        next_stage, due = entry.review_stage, entry.next_review_date
    elif retreat:
        next_stage = max(0, entry.review_stage - 1)
        due = today + timedelta(days=INTERVALS[next_stage])
    else:
        next_stage, due = advance(entry.review_stage, today)
    new_status = 'learned' if due is None else 'reviewing'
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if is_word:
        entry.learning_status = new_status
        entry.review_completed_at = now if new_status == 'learned' else None
        entry.review_retry_anchor_date = None
    else:
        entry.status = new_status
        entry.completed_at = now if new_status == 'learned' else None
    entry.learned_at = entry.learned_at or now
    entry.review_stage, entry.next_review_date = next_stage, due
    lesson.review_stage, lesson.next_review = min(next_stage + 1, 5), due
    record(db, key=f'lesson:{lesson.id}:{run["id"]}', course_id=entry.course_id,
           kind=kind, mode=mode, entry_id=entry.id,
           hints=run.get('assisted', 0), mistakes=run.get('mistakes', 0),
           recall_correct=run.get('recall_correct'), recall_attempts=run.get('recall_attempts'))


def practice_completion(db, row):
    prefs = db.get(UserPreferences, 1)
    if prefs and prefs.record_practice_activity:
        record(db, key=f'practice:{row.id}', course_id=row.course_id,
               kind='practice', mode=row.mode)


def backfill(db):
    """Import observable historical facts only; never invent lost practice history."""
    from app.models.topic import Topic
    from app.models.review_event import ReviewEvent
    from app.models.activity import CompletionReceipt
    from sqlalchemy import delete
    db.execute(delete(CompletionReceipt).where(CompletionReceipt.completed_at < datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1)))
    for model, kind in ((Word, 'word'), (Topic, 'topic')):
        for row in db.scalars(select(model).where(model.learned_at.is_not(None))):
            existing = db.scalar(select(StudyActivity.id).where(
                StudyActivity.course_id == row.course_id, StudyActivity.kind == kind,
                or_(StudyActivity.entry_uid == row.uid, StudyActivity.entry_uid == f'legacy:{row.course_id}:{kind}:{row.id}'), StudyActivity.mode == 'learn'))
            if not existing:
                record(db, key=f'legacy-learn:{kind}:{row.uid}', course_id=row.course_id,
                       kind=kind, mode='learn', entry_id=row.id, occurred_at=row.learned_at)
    for event in db.scalars(select(ReviewEvent)):
        record(db, key=f'legacy-review:{event.id}', course_id=event.course_id,
               kind='word', mode='review', entry_id=event.word_id, occurred_at=event.reviewed_at)


def reading_completion(db, course_id, run_id):
    from app.crud.practice import course
    course(db, course_id)
    prefs = db.get(UserPreferences, 1)
    if prefs and prefs.record_practice_activity:
        record(db, key=f'reading:{course_id}:{run_id}', course_id=course_id,
               kind='practice', mode='reading')
    db.commit()
    return {'completed': True}
