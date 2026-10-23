from uuid import uuid4
import enum
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TopicStatus(str, enum.Enum):
    new = "new"
    learning = "learning"
    reviewing = "reviewing"
    learned = "learned"


class Topic(Base):
    __tablename__ = "topics"

    id: Mapped[int] = mapped_column(primary_key=True)
    uid: Mapped[str] = mapped_column(String(36), unique=True, default=lambda: str(uuid4()), server_default=text("(lower(hex(randomblob(16))))"))
    course_id: Mapped[int] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text, default=None)
    level: Mapped[str | None] = mapped_column(String(2), default=None)
    order_index: Mapped[int] = mapped_column(default=0)
    status: Mapped[TopicStatus] = mapped_column(default=TopicStatus.new)
    review_stage: Mapped[int] = mapped_column(default=0)
    next_review_date: Mapped[date | None] = mapped_column(Date, default=None)
    learned_at: Mapped[datetime | None] = mapped_column(DateTime, default=None)
    legacy_completed_at: Mapped[datetime | None] = mapped_column(DateTime, default=None)
    lesson_json: Mapped[str | None] = mapped_column(Text, default=None)
    labels: Mapped[list["Label"]] = relationship("Label", secondary="topic_labels", lazy="selectin")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
