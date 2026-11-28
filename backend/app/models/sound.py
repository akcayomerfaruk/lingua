"""Archived sentence audio; active sound work stays in process memory."""
from sqlalchemy import ForeignKey, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class SoundReference(Base):
    __tablename__ = 'sound_references'
    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey('practice_sessions.id', ondelete='CASCADE'), index=True)
    segment: Mapped[str] = mapped_column(String(80))
    audio: Mapped[bytes] = mapped_column(LargeBinary)
    model: Mapped[str] = mapped_column(String(120))
