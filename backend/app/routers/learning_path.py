from fastapi import APIRouter, Depends, Response, Query
from datetime import date
from typing import Literal
from sqlalchemy.orm import Session
from app.database import get_db
from app.crud import learning_path as crud
from app.schemas.learning_path import LessonRequest, LessonOpenRequest, LessonAction, SpeechRequest

router = APIRouter(prefix='/languages/{course_id}/learning-path', tags=['learning-path'])

@router.get('/agenda')
def agenda(course_id: int, group: Literal['word_review', 'topic_review', 'word_learning', 'topic_learning'],
           day: date = Query(...), page: int = Query(1, ge=1), page_size: int = Query(5, ge=1, le=20), db: Session = Depends(get_db)):
    return crud.agenda(db, course_id, group, day, page, page_size)

@router.get('/lessons')
def lessons(course_id: int, db: Session = Depends(get_db)):
    return crud.lessons(db, course_id)

@router.post('/lessons')
def create_lesson(course_id: int, body: LessonRequest, db: Session = Depends(get_db)):
    return crud.create_lesson(db, course_id, body)

@router.get('/lessons/{lesson_id}')
def lesson(course_id: int, lesson_id: int, db: Session = Depends(get_db)):
    return crud.lesson_view(crud.get_lesson(db, course_id, lesson_id))

@router.post('/lessons/{lesson_id}/actions')
def lesson_action(course_id: int, lesson_id: int, body: LessonAction, db: Session = Depends(get_db)):
    return crud.lesson_action(db, course_id, lesson_id, body)

@router.post('/lessons/{lesson_id}/open')
def open_lesson(course_id: int, lesson_id: int, body: LessonOpenRequest | None = None, db: Session = Depends(get_db)):
    options = body or LessonOpenRequest()
    return crud.open_lesson(db, course_id, lesson_id, restart=options.new_attempt,
                            refresh_content=options.refresh_content, text_model=options.text_model)

@router.post('/speech')
def speech(course_id: int, body: SpeechRequest, db: Session = Depends(get_db)):
    audio = crud.speech(db, course_id, body.text)
    return Response(audio, media_type='audio/wav', headers={'Cache-Control': 'no-store'})
