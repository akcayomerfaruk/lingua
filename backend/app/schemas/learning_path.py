from typing import Literal
from pydantic import BaseModel, Field, model_validator


class LessonRequest(BaseModel):
    word_id: int | None = None
    topic_id: int | None = None

    @model_validator(mode='after')
    def one_entry(self):
        if (self.word_id is None) == (self.topic_id is None):
            raise ValueError('Select one word or topic')
        return self


class Example(BaseModel):
    sentence: str = Field(min_length=1, max_length=500)
    translation: str = Field(min_length=1, max_length=600)
    collocation: str = Field(min_length=1, max_length=200)


class Exercise(BaseModel):
    sentence: str = Field(min_length=1, max_length=500)
    translation: str = Field(min_length=1, max_length=600)
    hint: str = Field(min_length=1, max_length=400)
    accepted: list[str] = Field(min_length=1, max_length=8)


class LessonContent(BaseModel):
    term: str = Field(min_length=1, max_length=200)
    meaning: str = Field(min_length=1, max_length=800)
    part_of_speech: str = Field(min_length=1, max_length=50)
    note: str = Field(min_length=1, max_length=2500)
    examples: list[Example] = Field(min_length=6, max_length=6)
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
    action: Literal['next', 'answer', 'review', 'help', 'reveal', 'replace', 'dev_arrange', 'dev_write', 'restart', 'advance', 'retreat']
    answer: str = Field(default='', max_length=1000)
    token_indexes: list[int] | None = Field(default=None, max_length=60)


class AnswerJudgement(BaseModel):
    verdict: Literal['correct', 'valid_alternative', 'try_again', 'uncertain']
    explanation: str = Field(min_length=1, max_length=700)


class TargetPresence(BaseModel):
    all_present: bool


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
