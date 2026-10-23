from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

Mode = Literal['reading', 'listening', 'grammar', 'chat', 'writing', 'speaking', 'shadowing', 'pronunciation']


class Chain(BaseModel):
    models: list[str] = Field(min_length=1, max_length=16)
    auto_fallback: bool = True

    @field_validator('models')
    @classmethod
    def names(cls, value):
        import re
        if any(not re.fullmatch(r'gemini-[A-Za-z0-9._-]{1,100}', x) for x in value):
            raise ValueError('Invalid model name')
        return list(dict.fromkeys(value))


class SettingsUpdate(BaseModel):
    text: Chain
    live: Chain
    speech: Chain


class PracticeCreate(BaseModel):
    mode: Mode
    level: Literal['auto', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] = 'auto'
    word_selection: Literal['auto', 'manual', 'none'] | None = None
    topic_selection: Literal['auto', 'manual', 'none'] | None = None
    writing_format: Literal['essay', 'article', 'journal', 'letter', 'opinion'] = 'essay'
    source: Literal['free', 'notebook', 'selected'] = 'free'
    topic: str = Field(default='', max_length=500)
    word_ids: list[int] = Field(default_factory=list, max_length=20)
    topic_ids: list[int] = Field(default_factory=list, max_length=5)
    material: str = Field(default='', max_length=15000)
    parent_id: int | None = None


class PracticeAction(BaseModel):
    request_id: str | None = Field(default=None, min_length=1, max_length=100)
    revision: int = Field(ge=0)
    action: Literal['draft', 'generate', 'message', 'evaluate', 'answers', 'finish', 'transcript', 'select_model', 'hint', 'explain', 'listening_progress']
    text: str = Field(default='', max_length=20000)
    answers: list[int] = Field(default_factory=list, max_length=10)
    role: Literal['user', 'assistant'] = 'user'
    position: float | None = Field(default=None, ge=0, le=86400, allow_inf_nan=False)
    speed: Literal[0.75, 1.0, 1.25] | None = None
    selections: list[int | None] | None = Field(default=None, max_length=6)


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=1500)
    options: list[str] = Field(min_length=2, max_length=5)
    answer: int = Field(ge=0)
    explanation: str = Field(min_length=1, max_length=2000)
    evidence: str = Field(default='', max_length=1500)

    @model_validator(mode='after')
    def correct_index(self):
        if self.answer >= len(self.options) or any(not x.strip() for x in self.options):
            raise ValueError('Invalid question choices')
        return self


class Material(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    passage: str = Field(min_length=1, max_length=15000)
    questions: list[Question] = Field(min_length=1, max_length=6)


class SoundMaterial(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    passage: str = Field(min_length=1, max_length=3000)
    questions: list[Question] = Field(default_factory=list, max_length=0)


class WritingTask(BaseModel):
    title: str
    prompt: str


class Feedback(BaseModel):
    summary: str = Field(min_length=1, max_length=3000)
    strengths: list[str] = Field(max_length=5)
    improvements: list[str] = Field(max_length=5)
    revision: str = Field(default='', max_length=20000)


class LanguageNote(BaseModel):
    kind: Literal['minor', 'major', 'good', 'excellent']
    quote: str = Field(max_length=500)
    explanation: str = Field(max_length=1500)
    suggestion: str = Field(default='', max_length=500)


class Reply(BaseModel):
    notes: list[LanguageNote] = Field(default_factory=list, max_length=4)
    reply: str = Field(min_length=1, max_length=5000)
    correction: str = Field(default='', max_length=3000)
