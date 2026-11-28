"""Process-local practice content with explicit archiving on completion."""
import copy
import secrets
import threading
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta

MODES = frozenset({'writing', 'chat', 'speaking', 'shadowing', 'pronunciation'})
IDLE_SECONDS = 30 * 60
lock = threading.RLock()
rows = {}

@dataclass
class TransientPractice:
    id: int
    course_id: int
    mode: str
    state: dict
    status: str = 'active'
    revision: int = 0
    audio: bytes | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    touched: float = field(default_factory=time.monotonic)
    takes: dict = field(default_factory=dict)
    sound_audio: dict = field(default_factory=dict)

def key(db, sid):
    return (db.get_bind(), sid)


def discard_course(db, cid):
    with lock:
        for k in list(rows):
            if k[0] is db.get_bind() and rows[k].course_id == cid:
                del rows[k]

def prune():
    with lock:
        cutoff = time.monotonic() - IDLE_SECONDS
        for k in list(rows):
            if rows[k].touched < cutoff:
                del rows[k]

def create(db, cid, mode, state):
    prune()
    with lock:
        if len(rows) >= 128:
            from app.crud.practice import PracticeError
            raise PracticeError('practice_capacity', 503)
        sid = -secrets.randbelow(2**52 - 1) - 1
        while key(db, sid) in rows:
            sid = -secrets.randbelow(2**52 - 1) - 1
        row = TransientPractice(sid, cid, mode, copy.deepcopy(state))
        rows[key(db, sid)] = row
        return copy.deepcopy(row)

def get(db, cid, sid):
    from app.crud.practice import PracticeError
    prune()
    with lock:
        row = rows.get(key(db, sid))
        if not row or row.course_id != cid:
            raise PracticeError('not_found', 404)
        row.touched = time.monotonic()
        return copy.deepcopy(row)

def touch(db, cid, sid):
    from app.crud.practice import PracticeError
    prune()
    with lock:
        row = rows.get(key(db, sid))
        if not row:
            from app.models.activity import CompletionReceipt
            receipt = db.get(CompletionReceipt, sid)
            if receipt and receipt.course_id == cid and receipt.completed_at >= datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1):
                return
        if not row or row.course_id != cid:
            raise PracticeError('not_found', 404)
        row.touched = time.monotonic()

def discard(db, cid, sid):
    from app.crud.practice import PracticeError
    with lock:
        row = rows.get(key(db, sid))
        if row and row.course_id != cid:
            raise PracticeError('not_found', 404)
        rows.pop(key(db, sid), None)

def save_archive(db, row, state, now):
    from app.models.practice import PracticeSession
    from app.models.learning_path import PronunciationTake

    material = state.get('material') or {}
    first_message = next((m['text'] for m in state['messages'] if m['role'] == 'user'), '')
    excerpt = state.get('draft') or first_message or material.get('passage') or state.get('input_material') or ''
    if row.mode in ('chat','speaking'):
        excerpt = next((m['text'] for m in state['messages'] if m['role'] == 'user' and len(m['text'].strip()) > 12), first_message) or state.get('input_material') or ''
    summary = ' '.join(excerpt.split())
    title = (state.get('assignment') or {}).get('title') or material.get('title') or state.get('topic') or summary
    if row.mode in ('chat','speaking') and state.get('feedback', {}).get('title'):
        title = state['feedback']['title']
    archived_state = {k: v for k, v in state.items() if k != 'request_ids'}
    archived_state.update(saved_to_history=True, history_title=title[:80].strip(), history_excerpt=summary[:220])
    archive = PracticeSession(course_id=row.course_id, mode=row.mode, status='completed',
                              revision=row.revision + 1, state=archived_state, audio=row.audio,
                              created_at=row.created_at.replace(tzinfo=None), updated_at=now)
    db.add(archive)
    db.flush()
    for take in row.takes.values():
        db.add(PronunciationTake(session_id=archive.id, audio=take.audio, mime=take.mime,
                                 details=copy.deepcopy(getattr(take, 'details', {})),
                                 created_at=take.created_at.replace(tzinfo=None)))
    from app.models.sound import SoundReference
    for segment, asset in row.sound_audio.items():
        db.add(SoundReference(session_id=archive.id, segment=segment, audio=asset['audio'], model=asset['model']))
    return archive.id


def persist(db, snapshot, revision, state, extra, *, archive=False):
    from app.crud.practice import PracticeError, view
    with lock:
        row = rows.get(key(db, snapshot.id))
        if not row and extra.get('status') == 'completed':
            receipt = completion(db, snapshot.course_id, snapshot.id, revision)
            if receipt:
                return receipt
        if not row or row.course_id != snapshot.course_id:
            raise PracticeError('not_found', 404)
        if row.revision != revision:
            raise PracticeError('stale_session', 409)
        if extra.get('status') == 'completed':
            # Persist the optional completion fact before releasing content. A failed
            # commit keeps the in-memory session available for retry.
            from app.services.study import practice_completion
            practice_completion(db, row)
            from app.models.activity import CompletionReceipt
            from sqlalchemy import delete
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            db.execute(delete(CompletionReceipt).where(CompletionReceipt.completed_at < now - timedelta(days=1)))
            archive_id = save_archive(db, row, state, now) if archive else None
            db.add(CompletionReceipt(session_id=row.id, course_id=row.course_id, mode=row.mode,
                revision=revision + 1, created_at=row.created_at.replace(tzinfo=None), completed_at=now, archive_id=archive_id))
            db.commit()
        row.state = copy.deepcopy(state)
        row.revision += 1
        row.updated_at = datetime.now(timezone.utc)
        row.touched = time.monotonic()
        for name, value in extra.items():
            setattr(row, name, value)
        result = view(row)
        if row.status == 'completed':
            # Return completion acknowledgement, then immediately release all content.
            del rows[key(db, row.id)]
            return completion(db, row.course_id, row.id, revision)
        return result

def _sweep():
    while True:
        time.sleep(30)
        prune()

threading.Thread(target=_sweep, name='practice-memory-cleanup', daemon=True).start()


def completion(db, cid, sid, revision):
    from app.models.activity import CompletionReceipt
    from app.crud.practice import PracticeError
    receipt = db.get(CompletionReceipt, sid)
    if not receipt or receipt.course_id != cid or receipt.completed_at < datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1):
        return None
    if revision != receipt.revision - 1:
        raise PracticeError('stale_session', 409)
    result = dict(id=sid, mode=receipt.mode, status='completed', revision=receipt.revision,
                state={}, has_audio=False, created_at=receipt.created_at.isoformat(),
                updated_at=receipt.completed_at.isoformat())
    if receipt.archive_id is not None:
        result['archive_id'] = receipt.archive_id
    return result
