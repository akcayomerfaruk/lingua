from datetime import date, datetime
from typing import Literal, Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.models.topic import TopicStatus
from app.schemas.label import LabelRead


class TopicBase(BaseModel):
    title: str
    description: str | None = None
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"] | None = None
    order_index: int = 0
    status: TopicStatus = TopicStatus.new


NotebookTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]

class TopicCreate(TopicBase):
    title: NotebookTitle
    description: str | None = Field(default=None, max_length=4000)
    label_ids: list[int] = []


class TopicUpdate(BaseModel):
    study_progress: Literal["preserve", "reset"] | None = None
    label_ids: list[int] | None = None
    title: NotebookTitle | None = None
    description: str | None = Field(default=None, max_length=4000)
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"] | None = None
    order_index: int | None = None
    status: TopicStatus | None = None


    @field_validator('title', 'label_ids', 'order_index', 'status')
    @classmethod
    def nonnull_title(cls, value):
        if value is None:
            raise ValueError('field cannot be null')
        return value


class TopicSuggestRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"] | None = None


class TopicSuggestedFields(BaseModel):
    description: str = Field(min_length=10, max_length=1500)
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]


class TopicSuggestResponse(TopicSuggestedFields):
    model: str


class TopicRead(TopicBase):
    model_config = ConfigDict(from_attributes=True)

    labels: list[LabelRead] = []
    review_stage: int = 0
    next_review_date: date | None = None
    learned_at: datetime | None = None
    id: int
    course_id: int
    completed_at: datetime | None
    created_at: datetime


class TopicCreated(TopicRead):
    uid: str


class TopicPage(BaseModel):
    items: list[TopicRead]
    total: int
    page: int
    total_pages: int
