from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, field_validator, StringConstraints


class LabelBase(BaseModel):
    name: str
    color: str | None = None


class LabelCreate(LabelBase):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class LabelUpdate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)] | None = None
    color: str | None = None
    order_index: int | None = None

    @field_validator('name', 'order_index')
    @classmethod
    def nonnull(cls, value):
        if value is None:
            raise ValueError('field cannot be null')
        return value


class LabelRead(LabelBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: int
    scope: str
    order_index: int
    created_at: datetime
