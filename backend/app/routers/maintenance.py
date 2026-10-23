from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.crud import maintenance
from app.services import backups
from app.crud.practice import PracticeError

router = APIRouter(prefix='/settings', tags=['maintenance'])


class Preferences(BaseModel):
    record_practice_activity: bool = False


@router.get('/privacy', response_model=Preferences)
def preferences(db: Session = Depends(get_db)):
    return maintenance.preferences(db)


@router.patch('/privacy', response_model=Preferences)
def save_preferences(body: Preferences, db: Session = Depends(get_db)):
    return maintenance.save_preferences(db, body.record_practice_activity)


@router.post('/backup')
def backup(db: Session = Depends(get_db)):
    path = backups.snapshot(db.get_bind())
    return FileResponse(path, filename=path.name, media_type='application/octet-stream')


@router.post('/restore/inspect')
async def inspect_restore(request: Request, db: Session = Depends(get_db)):
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > backups.MAX_BYTES:
            raise PracticeError('invalid_backup', 413)
        chunks.append(chunk)
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(backups.stage, db.get_bind(), b''.join(chunks))


class Restore(BaseModel):
    token: str


@router.post('/restore')
def restore(body: Restore, request: Request, db: Session = Depends(get_db)):
    backups.queue_restore(db.get_bind(), body.token)
    request.app.state.restore_pending = True
    return {'restart_required': True}
