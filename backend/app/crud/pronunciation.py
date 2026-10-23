from sqlalchemy import select, func
from app.crud.practice import get, PracticeError
from app.models.learning_path import PronunciationTake
from app.services import transient_practice
from types import SimpleNamespace
from datetime import datetime, timezone
import time


def listing(db, cid, sid):
    session = get(db, cid, sid)
    if sid < 0:
        return [{'id': tid, 'created_at': take.created_at.isoformat()} for tid, take in sorted(session.takes.items(), reverse=True)]
    return [{'id': r.id, 'created_at': r.created_at.isoformat()} for r in db.scalars(
        select(PronunciationTake).where(PronunciationTake.session_id == sid).order_by(PronunciationTake.id.desc()))]


def save(db, cid, sid, mime, audio):
    session = get(db, cid, sid)
    if session.mode != 'pronunciation' or session.status != 'active':
        raise PracticeError('invalid_action')
    if mime.split(';')[0] not in ('audio/webm', 'audio/ogg', 'audio/mp4') or not audio or len(audio) > 5_000_000:
        raise PracticeError('invalid_audio')
    if sid < 0:
        with transient_practice.lock:
            get(db, cid, sid)
            row = transient_practice.rows[transient_practice.key(db, sid)]
            if len(row.takes) >= 5:
                raise PracticeError('recording_limit')
            tid = max(row.takes, default=0) + 1
            row.takes[tid] = SimpleNamespace(id=tid, audio=audio, mime=mime[:60], created_at=datetime.now(timezone.utc))
            row.touched = time.monotonic()
        return listing(db, cid, sid)
    if db.scalar(select(func.count()).select_from(PronunciationTake).where(PronunciationTake.session_id == sid)) >= 5:
        raise PracticeError('recording_limit')
    row = PronunciationTake(session_id=sid, mime=mime[:60], audio=audio)
    db.add(row)
    db.commit()
    return listing(db, cid, sid)


def get_take(db, cid, sid, tid):
    session = get(db, cid, sid)
    if sid < 0:
        row = session.takes.get(tid)
        if row is None:
            raise PracticeError('not_found', 404)
        return row
    row = db.get(PronunciationTake, tid)
    if not row or row.session_id != sid:
        raise PracticeError('not_found', 404)
    return row


def remove(db, cid, sid, tid):
    if sid < 0:
        with transient_practice.lock:
            get_take(db, cid, sid, tid)
            del transient_practice.rows[transient_practice.key(db, sid)].takes[tid]
        return
    db.delete(get_take(db, cid, sid, tid))
    db.commit()
