from typing import Literal
from pydantic import BaseModel, Field, model_validator


class LessonRequest(BaseModel):
    word_id: int | None = None
    topic_id: int | None = None
    new_attempt: bool = False
    text_model: str | None = Field(default=None, max_length=107)

    @model_validator(mode='after')
    def one_entry(self):
        if (self.word_id is None) == (self.topic_id is None):
            raise ValueError('Select one word or topic')
        return self


class LessonOpenRequest(BaseModel):
    new_attempt: bool = False
    refresh_content: bool = False
    text_model: str | None = Field(default=None, max_length=107)


class Example(BaseModel):
    sentence: str = Field(min_length=1, max_length=500)
    translation: str = Field(min_length=1, max_length=600)
    collocation: str = Field(min_length=1, max_length=200)


class Exercise(BaseModel):
    sentence: str = Field(min_length=1, max_length=500)
    translation: str = Field(min_length=1, max_length=600)
    # Legacy payloads may contain a hint. Current hints are generated on demand.
    hint: str = Field(default='', max_length=400)
    # The server includes sentence itself. The model may return only alternatives.
    accepted: list[str] = Field(default_factory=list, max_length=8)


class UsagePattern(BaseModel):
    form: str = Field(min_length=1, max_length=180)
    explanation: str = Field(min_length=1, max_length=400)


class LessonTeaching(BaseModel):
    overview: str = Field(min_length=1, max_length=1000)
    patterns: list[UsagePattern] = Field(min_length=1, max_length=4)
    usage_note: str = Field(max_length=500)
    common_mistake: str = Field(max_length=500)


class LessonContent(BaseModel):
    term: str = Field(min_length=1, max_length=200)
    meaning: str = Field(min_length=1, max_length=800)
    part_of_speech: str = Field(min_length=1, max_length=50)
    note: str = Field(default='', max_length=2500)
    teaching: LessonTeaching
    examples: list[Example] = Field(min_length=6, max_length=6)
    arrange: list[Exercise] = Field(min_length=5, max_length=5)
    write: list[Exercise] = Field(min_length=5, max_length=5)


class LessonExercises(BaseModel):
    arrange: list[Exercise] = Field(min_length=5, max_length=5)
    write: list[Exercise] = Field(min_length=5, max_length=5)


def response_schema(model):
    schema = model.model_json_schema()
    definitions = schema.pop('$defs', {})
    def expand(value):
        if isinstance(value, dict):
            if '$ref' in value:
                return expand(definitions[value['$ref'].split('/')[-1]])
            return {k: ({name: expand(item) for name, item in v.items()} if k == 'properties' else expand(v))
                    for k, v in value.items() if k not in ('title', 'default')}
        if isinstance(value, list):
            return [expand(v) for v in value]
        return value
    return expand(schema)


class LessonAction(BaseModel):
    revision: int = Field(ge=0)
    request_id: str = Field(min_length=1, max_length=100)
    action: Literal['next', 'prepare', 'answer', 'review', 'help', 'reveal', 'replace', 'dev_arrange', 'dev_write', 'restart', 'advance', 'retreat']
    answer: str = Field(default='', max_length=1000)
    token_indexes: list[int] | None = Field(default=None, max_length=60)
    text_model: str | None = Field(default=None, max_length=107)


class AnswerChecks(BaseModel):
    meaning: Literal['complete', 'incomplete', 'different', 'uncertain']
    grammar: Literal['correct', 'minor_error', 'incorrect', 'uncertain']
    focus: Literal['met', 'missing', 'uncertain']


class FeedbackIssue(BaseModel):
    kind: Literal['meaning', 'grammar', 'spelling', 'focus']
    severity: Literal['note', 'error']
    original: str = Field(max_length=300)
    replacement: str = Field(max_length=300)
    explanation: str = Field(min_length=1, max_length=400)


class AnswerJudgement(BaseModel):
    verdict: Literal['correct', 'valid_alternative', 'try_again', 'uncertain']
    explanation: str = Field(min_length=1, max_length=700)
    checks: AnswerChecks
    issues: list[FeedbackIssue] = Field(max_length=3)
    corrected: str = Field(max_length=500)
    retry_hint: str = Field(default='', max_length=240)


class AnswerJudgementReview(BaseModel):
    valid: bool
    issues: list[str] = Field(max_length=5)


class SentenceHint(BaseModel):
    hint: str = Field(min_length=1, max_length=700)
    steps: list[str] = Field(default_factory=list, max_length=4)
    note: str = Field(default='', max_length=400)


class LessonQualityReview(BaseModel):
    valid: bool
    issues: list[str] = Field(max_length=8)
    native_texts: list[str] = Field(min_length=1, max_length=23)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
