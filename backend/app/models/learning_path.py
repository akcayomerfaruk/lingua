"""Additive learning records: legacy words, topics and attempts remain intact."""
from datetime import datetime, date
from sqlalchemy import ForeignKey, String, JSON, DateTime, Date, LargeBinary, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class ContextLesson(Base):
    __tablename__ = 'context_lessons'
    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey('courses.id', ondelete='CASCADE'), index=True)
    word_id: Mapped[int | None] = mapped_column(ForeignKey('words.id', ondelete='SET NULL'), nullable=True)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey('topics.id', ondelete='SET NULL'), nullable=True)
    content: Mapped[dict] = mapped_column(JSON)
    stage: Mapped[int] = mapped_column(default=0)
    revision: Mapped[int] = mapped_column(default=0)
    attempts: Mapped[list] = mapped_column(JSON, default=list)
    review_stage: Mapped[int] = mapped_column(default=0)
    next_review: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class PronunciationTake(Base):
    __tablename__ = 'pronunciation_takes'
    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey('practice_sessions.id', ondelete='CASCADE'), index=True)
    mime: Mapped[str] = mapped_column(String(60))
    audio: Mapped[bytes] = mapped_column(LargeBinary)
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
