from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.course import Course


class CourseDeletion(Base):
    """Keep a notebook intact during its short undo window."""
    __tablename__ = 'course_deletions'
    __table_args__ = (Index('uq_pending_course_deletion', 'course_id', unique=True,
                           sqlite_where=text('restored_at IS NULL')),)

    token: Mapped[str] = mapped_column(String(64), primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey('courses.id', ondelete='CASCADE'), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    restored_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    course: Mapped[Course] = relationship(lazy='selectin')
