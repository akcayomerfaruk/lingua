"""Course-scoped sound reference storage and transfer."""
import copy
import threading
from contextlib import contextmanager
from sqlalchemy import select
from app.models.sound import SoundReference
from app.services import sound, transient_practice, practice_ai

_guard = threading.Lock()
_locks = {}


@contextmanager
def operation(db, sid, scope):
    key = (db.get_bind(),sid,scope)
    with _guard:
        entry = _locks.setdefault(key, [threading.RLock(),0])
        entry[1] += 1
    try:
        with entry[0]:
            yield
    finally:
        with _guard:
            entry[1] -= 1
            if not entry[1]:
                del _locks[key]


def assets(db, row):
    if row.id < 0:
        return copy.deepcopy(row.sound_audio)
    return {r.segment:{'audio':r.audio,'model':r.model} for r in db.scalars(
        select(SoundReference).where(SoundReference.session_id==row.id))}


def inherit(db, parent, child):
    """A transition shares the exact material and already prepared audio."""
    with transient_practice.lock:
        row = transient_practice.rows[transient_practice.key(db,child.id)]
        for name in ('material','sound_focus','sound_target','sound_ready'):
            if name in parent.state:
                row.state[name] = copy.deepcopy(parent.state[name])
        row.audio = parent.audio
        row.sound_audio = assets(db,parent)
        return copy.deepcopy(row)


def audio(db, cid, sid, segment='all', *, create=False):
    from app.crud.practice import get, persist, settings, PracticeError
    with operation(db,sid,f'audio:{segment}'):
        db.expire_all()
        row = get(db,cid,sid)
        if row.mode not in ('shadowing','pronunciation'):
            raise PracticeError('invalid_action')
        text = sound.reference(row.state,segment)
        existing = row.audio if segment=='all' else assets(db,row).get(segment,{}).get('audio')
        if existing:
            return existing
        if not create:
            raise PracticeError('not_found',404)
        if sid>=0 or row.status!='active':
            raise PracticeError('session_completed',409)
        value, model = practice_ai.speech(settings(db)['speech'],text)
        # Unrelated preparation may have changed revision; merge into latest state.
        row = get(db,cid,sid)
        if len(value)+len(row.audio or b'')+sum(len(a['audio']) for a in row.sound_audio.values())>50_000_000:
            raise PracticeError('sound_audio_limit',409)
        state = copy.deepcopy(row.state)
        state['sound_ready'] = list(dict.fromkeys([*state.get('sound_ready',[]),segment]))
        extra = {}
        if segment=='all':
            state['audio_model'] = model
            extra['audio'] = value
        else:
            extra['sound_audio'] = {**row.sound_audio,segment:{'audio':value,'model':model}}
        persist(db,row,row.revision,state,**extra)
        return value
