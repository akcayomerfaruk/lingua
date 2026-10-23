from typing import Literal
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.database import get_db
from app.crud import topic_study

router = APIRouter(prefix='/languages/{course_id}/topic-study', tags=['topic-study'])


class Action(BaseModel):
    revision: int = Field(ge=0)
    request_id: str = Field(min_length=1, max_length=100)
    action: Literal['generate', 'answers', 'retry', 'success', 'retry_tomorrow', 'restart']
    answers: list[int] = Field(default_factory=list, max_length=6)


@router.get('/overview')
def overview(course_id: int, db: Session = Depends(get_db)):
    return topic_study.overview(db, course_id)


@router.post('/current')
def current(course_id: int, kind: Literal['learn', 'review'], db: Session = Depends(get_db)):
    return topic_study.current(db, course_id, kind)


@router.post('/{session_id}/actions')
def act(course_id: int, session_id: int, data: Action, db: Session = Depends(get_db)):
    return topic_study.act(db, course_id, session_id, data)


@router.get('/{session_id}')
def read(course_id: int, session_id: int, db: Session = Depends(get_db)):
    return topic_study.read(db, course_id, session_id)
