from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, JSON, LargeBinary, String, func, Index, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class AISettings(Base):
    __tablename__ = 'ai_settings'
    id: Mapped[int] = mapped_column(primary_key=True)
    config: Mapped[dict] = mapped_column(JSON, default=dict)


class PracticeSession(Base):
    __tablename__ = 'practice_sessions'
    __table_args__ = (Index('uq_topic_study_active', 'course_id', text("json_extract(state, '$.kind')"),
                           unique=True, sqlite_where=text("status='active' AND json_extract(state, '$.program')=1")),)
    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey('courses.id', ondelete='CASCADE'), index=True)
    mode: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default='active')
    revision: Mapped[int] = mapped_column(default=0)
    state: Mapped[dict] = mapped_column(JSON, default=dict)
    audio: Mapped[bytes | None] = mapped_column(LargeBinary, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
