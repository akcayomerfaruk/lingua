from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import reading
from app.schemas.reading import ReadingCreate, ReadingText, ReadingAnswers, ReadingSelection, ReadingSave, ReadingPrepare

router = APIRouter(prefix='/languages/{course_id}/reading', tags=['reading'])


@router.post('/passage')
def passage(course_id: int, body: ReadingCreate, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.passage(db, course_id, body)


@router.post('/questions')
def questions(course_id: int, body: ReadingText, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.questions(db, course_id, body)


@router.post('/answers')
def answers(course_id: int, body: ReadingAnswers, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.answers(db, course_id, body)


@router.post('/explain')
def explain(course_id: int, body: ReadingSelection, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.explain(db, course_id, body)


@router.post('/save')
def save(course_id: int, body: ReadingSave, db: Session = Depends(get_db)):
    return reading.save(db, course_id, body)


@router.post('/prepare')
def prepare(course_id: int, body: ReadingPrepare, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.prepare(db, course_id, body)


from uuid import UUID
from pydantic import BaseModel
from app.services.study import reading_completion

class ReadingFinish(BaseModel):
    run_id: UUID

@router.post('/finish')
def finish(course_id: int, body: ReadingFinish, db: Session = Depends(get_db)):
    return reading_completion(db, course_id, str(body.run_id))
