from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.crud import reading
from app.schemas.reading import ReadingCreate, ReadingText, ReadingAnswers, ReadingSelection, ReadingSave, ReadingPrepare, ReadingRevision
from app.schemas.reading import ArchivedAnswers, ReadingArchive, ReadingFinish, ReadingQuestionAnswer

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


@router.post('/revise')
def revise(course_id: int, body: ReadingRevision, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.revise(db, course_id, body)


@router.post('/finish')
def finish(course_id: int, body: ReadingFinish, db: Session = Depends(get_db)):
    return reading.finish(db, course_id, body)


@router.get('/history')
def history(course_id: int, response: Response, q: str = Query('', max_length=200),
            page: int = Query(1, ge=1), sort: Literal['newest', 'oldest'] = 'newest',
            db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.history(db, course_id, q, page, page_size=8, sort=sort)


@router.post('/history')
def archive_history(course_id: int, body: ReadingArchive, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.archive_history(db, course_id, body)


@router.get('/history/{run_id}')
def open_history(course_id: int, run_id: UUID, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.open_history(db, course_id, str(run_id))


@router.post('/history/{run_id}/answers')
def answer_history(course_id: int, run_id: UUID, body: ArchivedAnswers, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.answer_history(db, course_id, str(run_id), body)


@router.post('/history/{run_id}/answer')
def answer_question(course_id: int, run_id: UUID, body: ReadingQuestionAnswer, response: Response, db: Session = Depends(get_db)):
    response.headers['Cache-Control'] = 'no-store'
    return reading.answer_question(db, course_id, str(run_id), body)


@router.delete('/history/{run_id}', status_code=204)
def delete_history(course_id: int, run_id: UUID, db: Session = Depends(get_db)):
    reading.delete_history(db, course_id, str(run_id))
