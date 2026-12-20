from datetime import date

from app.schemas.word import WordLevel, WordSort
from app.models.topic import TopicStatus
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session

from app import crud
from app.database import get_db
from app.models.topic import Topic
from app.schemas.topic import TopicCreate, TopicCreated, TopicRead, TopicPage, TopicSuggestRequest, TopicSuggestResponse, TopicUpdate
from app.services import topic_suggest

router = APIRouter(prefix="/languages/{course_id}/topics", tags=["topics"])


def _ensure_course(db: Session, course_id: int) -> None:
    if crud.course.get_course(db, course_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")


def _get_owned_topic(db: Session, course_id: int, topic_id: int) -> Topic:
    """Konuyu getirir ve gercekten bu kursa ait oldugunu dogrular (izolasyon)."""
    topic = crud.topic.get_topic(db, topic_id)
    if topic is None or topic.course_id != course_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Topic not found")
    return topic


@router.get("", response_model=list[TopicRead])
def list_topics(course_id: int, db: Session = Depends(get_db)):
    _ensure_course(db, course_id)
    return crud.topic.get_topics(db, course_id)


@router.post("", response_model=TopicCreated, status_code=status.HTTP_201_CREATED)
def create_topic(course_id: int, data: TopicCreate, db: Session = Depends(get_db)):
    _ensure_course(db, course_id)
    return crud.topic.create_topic(db, course_id, data)


@router.post("/suggest", response_model=TopicSuggestResponse)
def suggest_topic(course_id: int, data: TopicSuggestRequest, db: Session = Depends(get_db)):
    course = crud.course.get_course(db, course_id)
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    chain = crud.practice.settings(db)["text"]
    fields, model = topic_suggest.suggest(
        chain, data, course.target_language.name, course.native_language.name
    )
    return TopicSuggestResponse(**fields, model=model)


@router.get('/page', response_model=TopicPage)
def topic_page(course_id: int, page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
               search: str = Query('', max_length=200), mode: str = Query('', pattern='^(learn|review)?$'),
               status: list[TopicStatus] = Query(default=[]), level: list[WordLevel] = Query(default=[]),
               label_id: list[int] = Query(default=[]), sort: WordSort = 'term_asc', due_on: date | None = None,
               db: Session = Depends(get_db)):
    _ensure_course(db, course_id)
    return crud.topic.page(db, course_id, page, page_size, search, mode, status, level, label_id, sort, due_on=due_on)


@router.get('/counts')
def topic_counts(course_id: int, db: Session = Depends(get_db)):
    _ensure_course(db, course_id)
    return crud.topic.counts(db, course_id)


@router.get("/{topic_id}", response_model=TopicRead)
def get_topic(course_id: int, topic_id: int, db: Session = Depends(get_db)):
    return _get_owned_topic(db, course_id, topic_id)


@router.patch("/{topic_id}", response_model=TopicRead)
def update_topic(course_id: int, topic_id: int, data: TopicUpdate, db: Session = Depends(get_db)):
    topic = _get_owned_topic(db, course_id, topic_id)
    return crud.topic.update_topic(db, topic, data)


@router.delete("/{topic_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_topic(course_id: int, topic_id: int, expected_uid: str | None = None, db: Session = Depends(get_db)):
    if expected_uid is not None:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    topic = _get_owned_topic(db, course_id, topic_id)
    if expected_uid is not None and topic.uid != expected_uid:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Topic has been replaced")
    crud.topic.delete_topic(db, topic)
