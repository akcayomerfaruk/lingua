from typing import Literal

from pydantic import BaseModel, Field, model_validator
from app.schemas.practice import PracticeCreate, Question

Kind = Literal['word', 'phrase', 'topic']


class ReadingCreate(PracticeCreate):
    mode: Literal['reading'] = 'reading'
    length: Literal['tiny', 'short', 'medium', 'long', 'extended'] = 'medium'
    theme: Literal['auto', 'daily', 'science', 'fantasy', 'sport', 'cinema'] = 'auto'
    format: Literal['auto', 'story', 'article', 'news', 'dialogue', 'informative'] = 'auto'

    @model_validator(mode='after')
    def separate_sources(self):
        if self.material.strip() or self.parent_id:
            raise ValueError('Use the questions endpoint for your own text')
        return self


class Passage(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    passage: str = Field(min_length=1, max_length=15000)

    @model_validator(mode='after')
    def meaningful(self):
        if not self.title.strip() or not self.passage.strip():
            raise ValueError('Empty reading text')
        return self


class ReadingText(BaseModel):
    passage: str = Field(min_length=1, max_length=15000)


class Questions(BaseModel):
    questions: list[Question] = Field(min_length=4, max_length=4)


class ReadingAnswers(BaseModel):
    token: str = Field(max_length=60000)
    answers: list[int] = Field(min_length=4, max_length=4)


class ReadingSelection(ReadingText):
    selection: str = Field(min_length=1, max_length=500)
    start: int = Field(ge=0)
    end: int = Field(ge=1)
    kind: Kind | None = None

    @model_validator(mode='after')
    def exact_selection(self):
        if self.passage[self.start:self.end] != self.selection or self.end > len(self.passage):
            raise ValueError('Selection must match the passage')
        return self


class Analysis(BaseModel):
    explanation: str = Field(min_length=1, max_length=4000)
    kind: Kind
    reliable: bool
    term: str = Field(default='', max_length=200)
    meaning: str = Field(default='', max_length=1500)
    part_of_speech: str = Field(default='', max_length=50)
    level: Literal['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] = ''
    description: str = Field(default='', max_length=4000)
    example: str = Field(default='', max_length=1500)
    translation: str = Field(default='', max_length=1500)
    meanings: dict[str, str] = Field(default_factory=dict)

    @model_validator(mode='after')
    def meaningful(self):
        if not self.explanation.strip():
            raise ValueError('Empty explanation')
        if not self.reliable:
            return self
        if not self.level:
            raise ValueError('Missing level')
        if any(not getattr(self, name).strip() for name in ('explanation', 'term', 'meaning', 'example', 'translation')):
            raise ValueError('Incomplete explanation')
        if len(self.meanings) > 4 or any(not value.strip() or len(value) > 1500 for value in self.meanings.values()):
            raise ValueError('Incomplete meanings')
        return self


class SenseMatch(BaseModel):
    existing_id: int | None = None


class ReadingSave(BaseModel):
    tokens: list[str] = Field(min_length=1, max_length=50)


class ReadingPrepare(BaseModel):
    token: str = Field(max_length=60000)
