import copy
import hashlib
import re
import time
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from sqlalchemy import select
from app.crud.practice import get, settings, PracticeError
from app.crud.sound import operation
from app.models.learning_path import PronunciationTake
from app.services import transient_practice, sound


def take_view(take):
    details = copy.deepcopy(getattr(take,'details',{}) or {})
    details.pop('body_hash',None)
    details.pop('audio_hash',None)
    return {'id':take.id,'created_at':take.created_at.isoformat(),**details}


def listing(db, cid, sid):
    session = get(db,cid,sid)
    if session.mode!='pronunciation':
        raise PracticeError('invalid_action')
    if sid<0:
        return [take_view(take) for _,take in sorted(session.takes.items(),reverse=True)]
    return [take_view(r) for r in db.scalars(select(PronunciationTake).where(
        PronunciationTake.session_id==sid).order_by(PronunciationTake.id.desc()))]


def save(db, cid, sid, mime, audio, client_id=None, segment='all', reference_id=None):
    client_id = client_id or str(uuid.uuid4())
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,100}',client_id):
        raise PracticeError('invalid_selection')
    with operation(db,sid,'takes'):
        session = get(db,cid,sid)
        if session.mode!='pronunciation' or session.status!='active' or sid>=0:
            raise PracticeError('invalid_action')
        material = sound.material(session.state)
        sound.reference(session.state,segment)
        if reference_id and reference_id!=material['id']:
            raise PracticeError('stale_session',409)
        if not (session.audio if segment=='all' else session.sound_audio.get(segment)):
            raise PracticeError('reference_not_ready',409)
        body_hash = hashlib.sha256(audio).hexdigest()
        old = next((t for t in session.takes.values() if t.details.get('client_id')==client_id),None)
        if old:
            if old.details['body_hash']!=body_hash or old.details['segment']!=segment:
                raise PracticeError('stale_session',409)
            return listing(db,cid,sid)
        if len(session.takes)>=5:
            raise PracticeError('recording_limit')
        normalized, details = sound.decode(audio,mime)
        details.update(client_id=client_id,segment=segment,reference_id=material['id'],body_hash=body_hash,
                       focus=session.state.get('sound_focus','rhythm'))
        with transient_practice.lock:
            get(db,cid,sid)
            row = transient_practice.rows[transient_practice.key(db,sid)]
            tid = max(row.takes,default=0)+1
            row.takes[tid] = SimpleNamespace(id=tid,audio=normalized,mime='audio/wav',details=details,
                created_at=datetime.now(timezone.utc))
            row.touched = time.monotonic()
        return listing(db,cid,sid)


def get_take(db, cid, sid, tid):
    session = get(db,cid,sid)
    if session.mode!='pronunciation':
        raise PracticeError('invalid_action')
    if sid<0:
        row = session.takes.get(tid)
    else:
        row = db.get(PronunciationTake,tid)
        if row and row.session_id!=sid:
            row = None
    if row is None:
        raise PracticeError('not_found',404)
    return row


def remove(db, cid, sid, tid):
    with operation(db,sid,'takes'), transient_practice.lock:
        session = get(db,cid,sid)
        if sid>=0 or session.status!='active':
            raise PracticeError('session_completed',409)
        get_take(db,cid,sid,tid)
        del transient_practice.rows[transient_practice.key(db,sid)].takes[tid]


def evaluate(db, cid, sid, tid):
    with operation(db,sid,f'evaluate:{tid}'):
        session = get(db,cid,sid)
        if sid>=0 or session.status!='active':
            raise PracticeError('session_completed',409)
        take = get_take(db,cid,sid,tid)
        if take.details.get('silent'):
            raise PracticeError('recording_silent')
        if take.details.get('reference_id')!=sound.material(session.state)['id']:
            raise PracticeError('stale_session',409)
        chain = settings(db)['text']
        previous = take.details.get('analysis')
        if previous and previous.get('model')==chain['models'][0] and previous.get('policy')==1:
            return listing(db,cid,sid)
        feedback, _ = sound.evaluate(chain,session.state,take)
        feedback['policy'] = 1
        with transient_practice.lock:
            current = get_take(db,cid,sid,tid)
            if current.details['client_id']!=take.details['client_id']:
                raise PracticeError('stale_session',409)
            row = transient_practice.rows[transient_practice.key(db,sid)]
            row.takes[tid].details['analysis'] = feedback
        return listing(db,cid,sid)
