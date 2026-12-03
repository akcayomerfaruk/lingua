from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class ReadingHistory(Base):
    __tablename__ = 'reading_history'
    __table_args__ = (Index('ix_reading_history_course_finished', 'course_id', 'finished_at', 'run_id'),)

    course_id: Mapped[int] = mapped_column(ForeignKey('courses.id', ondelete='CASCADE'), primary_key=True)
    run_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    search_title: Mapped[str] = mapped_column(String(200))
    passage: Mapped[str] = mapped_column(Text)
    level: Mapped[str | None] = mapped_column(String(2))
    word_count: Mapped[int]
    question_count: Mapped[int]
    correct_count: Mapped[int | None]
    questions: Mapped[list[dict]] = mapped_column(JSON)
    selections: Mapped[list[int | None]] = mapped_column(JSON)
    checked_answers: Mapped[list[int | None] | None] = mapped_column(JSON(none_as_null=True))
    finished_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
