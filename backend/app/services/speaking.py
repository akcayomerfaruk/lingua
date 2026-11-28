"""Ordered, revisioned recognition records; never silently discard a conversation."""
from datetime import datetime, timezone
from uuid import uuid4

from app.services import chat_quality


def record(state, data):
    from app.crud.practice import PracticeError
    if not data.text.strip():
        raise PracticeError('empty_text')
    rows = [{**m, 'sequence': m.get('sequence', i)} for i, m in enumerate(chat_quality.messages(state))]
    mid = data.message_id or uuid4().hex
    previous = next((m for m in rows if m['id'] == mid), None)
    if previous:
        if previous.get('role') != data.role or (data.sequence is not None and previous['sequence'] != data.sequence):
            raise PracticeError('invalid_selection')
        if previous.get('edited') or data.message_revision <= previous.get('message_revision', 1):
            return rows
    sequence = previous['sequence'] if previous else data.sequence if data.sequence is not None else max((m['sequence'] for m in rows), default=-1) + 1
    if any(m['sequence'] == sequence and m['id'] != mid for m in rows):
        raise PracticeError('invalid_selection')
    try:
        captured = datetime.fromisoformat(data.captured_at.replace('Z','+00:00')).isoformat() if data.captured_at else datetime.now(timezone.utc).isoformat()
    except ValueError:
        raise PracticeError('invalid_selection') from None
    value = {'id':mid, 'sequence':sequence, 'role':data.role, 'text':data.text,
        'message_revision':data.message_revision, 'transcript_status':data.transcript_status,
        'interrupted':data.interrupted, 'created_at':captured, 'model':data.model, 'source':'speech_recognition'}
    return sorted([*[m for m in rows if m['id'] != mid], value], key=lambda m:m['sequence'])


def revise(state, data):
    from app.crud.practice import PracticeError
    rows = chat_quality.messages(state)
    row = next((m for m in rows if m['id'] == data.message_id), None)
    if not row or row['role'] != 'user' or not data.text.strip():
        raise PracticeError('invalid_selection')
    row.update(original_text=row.get('original_text',row['text']), text=data.text,
        edited=True, transcript_status='final', message_revision=row.get('message_revision',1)+1)
    return rows
