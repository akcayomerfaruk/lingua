from typing import Literal

from fastapi import APIRouter, Depends, Response, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import practice
from app.crud import pronunciation
from app.schemas.practice import PracticeAction, PracticeCreate, SettingsUpdate, ChatSelection

def no_store(response: Response):
    response.headers['Cache-Control'] = 'no-store'


router = APIRouter(tags=['practice'], dependencies=[Depends(no_store)])


@router.get('/settings/ai')
def settings(db: Session = Depends(get_db)):
    return practice.settings(db)


@router.patch('/settings/ai')
def save_settings(body: SettingsUpdate, db: Session = Depends(get_db)):
    return practice.save_settings(db, body)


@router.post('/settings/ai/test')
def test_settings(db: Session = Depends(get_db)):
    return practice.test_connection(db)


@router.get('/languages/{course_id}/practice')
def history(course_id: int, db: Session = Depends(get_db)):
    return practice.history(db, course_id)


@router.get('/languages/{course_id}/practice/history-page')
def history_page(course_id: int, page: int = Query(default=1, ge=1),
                 page_size: int = Query(default=5, ge=1, le=50),
                 search: str = Query(default='', max_length=100),
                 status: list[Literal['active', 'completed']] = Query(default=[]),
                 mode: list[Literal['grammar', 'reading', 'listening', 'speaking', 'chat', 'writing', 'shadowing', 'pronunciation']] = Query(default=[]),
                 sort: Literal['newest', 'oldest'] = 'newest', db: Session = Depends(get_db)):
    return practice.history_page(db, course_id, page, page_size, search, status, mode, sort)


@router.get('/languages/{course_id}/practice-summary')
def summary(course_id: int, days: int = Query(default=30, ge=1, le=365), db: Session = Depends(get_db)):
    return practice.summary(db, course_id, days)


@router.post('/languages/{course_id}/practice', status_code=201)
def create(course_id: int, body: PracticeCreate, db: Session = Depends(get_db)):
    return practice.create(db, course_id, body)


@router.get('/languages/{course_id}/practice/{session_id}')
def get(course_id: int, session_id: int, db: Session = Depends(get_db)):
    return practice.view(practice.get(db, course_id, session_id))


@router.delete('/languages/{course_id}/practice/{session_id}', status_code=204)
def delete(course_id: int, session_id: int, db: Session = Depends(get_db)):
    practice.delete(db, course_id, session_id)


@router.post('/languages/{course_id}/practice/{session_id}/heartbeat', status_code=204)
def heartbeat(course_id: int, session_id: int, db: Session = Depends(get_db)):
    practice.heartbeat(db, course_id, session_id)


@router.post('/languages/{course_id}/practice/{session_id}/discard', status_code=204)
def discard(course_id: int, session_id: int, db: Session = Depends(get_db)):
    if session_id >= 0:
        raise practice.PracticeError('invalid_action')
    practice.delete(db, course_id, session_id)


@router.post('/languages/{course_id}/practice/{session_id}/actions')
def action(course_id: int, session_id: int, body: PracticeAction, db: Session = Depends(get_db)):
    return practice.act(db, course_id, session_id, body)


@router.post('/languages/{course_id}/practice/{session_id}/explain')
def explain_chat(course_id: int, session_id: int, body: ChatSelection, db: Session = Depends(get_db)):
    return practice.explain_chat(db, course_id, session_id, body)


@router.post('/languages/{course_id}/practice/{session_id}/audio')
def audio(course_id: int, session_id: int, segment: str = Query(default='all',max_length=80), db: Session = Depends(get_db)):
    return Response(practice.audio(db, course_id, session_id,segment), media_type='audio/wav', headers={'Cache-Control': 'no-store'})


@router.get('/languages/{course_id}/practice/{session_id}/audio')
def saved_audio(course_id: int, session_id: int, segment: str = Query(default='all',max_length=80), db: Session = Depends(get_db)):
    return Response(practice.saved_audio(db, course_id, session_id,segment), media_type='audio/wav', headers={'Cache-Control': 'no-store'})


@router.post('/languages/{course_id}/practice/{session_id}/live-token')
def live(course_id: int, session_id: int, model: str, db: Session = Depends(get_db)):
    return practice.live(db, course_id, session_id, model)


@router.get('/languages/{course_id}/practice/{session_id}/recordings')
def recordings(course_id: int, session_id: int, db: Session = Depends(get_db)):
    return pronunciation.listing(db, course_id, session_id)


@router.post('/languages/{course_id}/practice/{session_id}/recordings')
async def save_recording(course_id: int, session_id: int, request: Request, segment: str = Query(default='all',max_length=80),
                         reference_id: str | None = Query(default=None,max_length=80), db: Session = Depends(get_db)):
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > 5_000_000:
            raise practice.PracticeError('invalid_audio', 413)
        chunks.append(chunk)
    return pronunciation.save(db, course_id, session_id, request.headers.get('content-type', ''), b''.join(chunks),
        request.headers.get('x-take-id'),segment,reference_id)


@router.post('/languages/{course_id}/practice/{session_id}/recordings/{take_id}/evaluate')
def evaluate_recording(course_id: int, session_id: int, take_id: int, db: Session = Depends(get_db)):
    return pronunciation.evaluate(db,course_id,session_id,take_id)


@router.get('/languages/{course_id}/practice/{session_id}/recordings/{take_id}')
def recording(course_id: int, session_id: int, take_id: int, db: Session = Depends(get_db)):
    row = pronunciation.get_take(db, course_id, session_id, take_id)
    return Response(row.audio, media_type=row.mime, headers={'Cache-Control': 'no-store'})


@router.delete('/languages/{course_id}/practice/{session_id}/recordings/{take_id}', status_code=204)
def delete_recording(course_id: int, session_id: int, take_id: int, db: Session = Depends(get_db)):
    pronunciation.remove(db, course_id, session_id, take_id)
