"""Invalidate old content atomically with notebook edits, without calling AI on save."""
import copy
from sqlalchemy import select
from app.models.learning_path import ContextLesson
from app.models.word import Word


def invalidate(db, entry, choice):
    from app.crud.practice import PracticeError
    pointer = ContextLesson.word_id if isinstance(entry, Word) else ContextLesson.topic_id
    rows = list(db.scalars(select(ContextLesson).where(pointer == entry.id)))
    active = any(r.stage in (1, 2, 4) and not r.content.get('run', {}).get('completed') for r in rows)
    if active and choice not in ('preserve', 'reset'):
        raise PracticeError('study_progress_choice', 409)
    for row in rows:
        content = copy.deepcopy(row.content)
        content['needs_refresh'] = True
        content['progress_policy'] = choice or 'reset'
        row.content = content
        row.revision += 1


def refresh_display(db, entry):
    """Presentation fields change in the same transaction without resetting progress."""
    for row in db.scalars(select(ContextLesson).where(ContextLesson.word_id == entry.id)):
        content = copy.deepcopy(row.content)
        content.update(phonetic=entry.phonetic, phonetic_native=entry.phonetic_native,
                       pronunciation_note=entry.pronunciation_note_native)
        row.content = content
        row.revision += 1
