"""Content-free, immutable completion facts shared by all study modes."""
from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class StudyActivity(Base):
    __tablename__ = 'study_activities'
    id: Mapped[int] = mapped_column(primary_key=True)
    event_key: Mapped[str] = mapped_column(String(160), unique=True)
    course_id: Mapped[int] = mapped_column(ForeignKey('courses.id', ondelete='CASCADE'), index=True)
    kind: Mapped[str] = mapped_column(String(20))
    mode: Mapped[str] = mapped_column(String(30))
    # Deliberately not an FK: removing a notebook entry must not erase activity counts.
    entry_id: Mapped[int | None] = mapped_column(nullable=True)
    entry_uid: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    outcome: Mapped[str] = mapped_column(String(20), default='completed')
    hints: Mapped[int] = mapped_column(default=0)
    mistakes: Mapped[int] = mapped_column(default=0)
    recall_correct: Mapped[int | None] = mapped_column(nullable=True)
    recall_attempts: Mapped[int | None] = mapped_column(nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), index=True)


class UserPreferences(Base):
    __tablename__ = 'user_preferences'
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    record_practice_activity: Mapped[bool] = mapped_column(default=False)


class CompletionReceipt(Base):
    """Short-lived transport acknowledgement, never practice content."""
    __tablename__ = 'completion_receipts'
    session_id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey('courses.id', ondelete='CASCADE'))
    mode: Mapped[str] = mapped_column(String(30))
    revision: Mapped[int] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(DateTime)
    completed_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    archive_id: Mapped[int | None]
