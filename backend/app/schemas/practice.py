from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

Mode = Literal['reading', 'listening', 'grammar', 'chat', 'writing', 'speaking', 'shadowing', 'pronunciation']
PassageTheme = Literal['auto', 'daily', 'science', 'fantasy', 'sport', 'cinema']
PassageFormat = Literal['auto', 'story', 'article', 'news', 'dialogue', 'informative']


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


class ListeningOptions(BaseModel):
    duration_seconds: Literal[30, 60, 120, 180, 300] = 120
    theme: PassageTheme = 'auto'
    format: PassageFormat = 'auto'


class PracticeCreate(BaseModel):
    mode: Mode
    level: Literal['auto', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] = 'auto'
    word_selection: Literal['auto', 'manual', 'none'] | None = None
    topic_selection: Literal['auto', 'manual', 'none'] | None = None
    writing_format: Literal['essay', 'article', 'journal', 'letter', 'opinion'] | None = 'essay'
    source: Literal['free', 'notebook', 'selected'] = 'free'
    topic: str = Field(default='', max_length=500)
    word_ids: list[int] = Field(default_factory=list, max_length=20)
    topic_ids: list[int] = Field(default_factory=list, max_length=5)
    material: str = Field(default='', max_length=15000)
    listening_title: str = Field(default='', max_length=200)
    listening_options: ListeningOptions | None = None
    publish_when_ready: bool = False
    parent_id: int | None = None
    sound_focus: Literal['sounds', 'stress', 'rhythm'] = 'rhythm'
    sound_target: str = Field(default='', max_length=120)


class PracticeAction(BaseModel):
    request_id: str | None = Field(default=None, min_length=1, max_length=100)
    revision: int = Field(ge=0)
    action: Literal['draft', 'generate', 'message', 'evaluate', 'answers', 'finish', 'archive_finish', 'transcript', 'revise_transcript', 'select_model', 'hint', 'explain', 'listening_progress', 'listening_answer', 'listening_questions']
    text: str = Field(default='', max_length=20000)
    answers: list[int] = Field(default_factory=list, max_length=10)
    role: Literal['user', 'assistant'] = 'user'
    message_id: str | None = Field(default=None, min_length=1, max_length=100)
    sequence: int | None = Field(default=None, ge=0, le=1000000)
    message_revision: int = Field(default=1, ge=1, le=1000000)
    transcript_status: Literal['final', 'partial'] = 'final'
    interrupted: bool = False
    captured_at: str | None = Field(default=None, max_length=60)
    model: str | None = Field(default=None, max_length=100)
    position: float | None = Field(default=None, ge=0, le=86400, allow_inf_nan=False)
    speed: float | None = Field(default=None, ge=0.25, le=4, allow_inf_nan=False)
    speaking_duration_ms: int | None = Field(default=None, ge=0, le=86_400_000, strict=True)
    selections: list[int | None] | None = Field(default=None, max_length=6)
    question_index: int | None = Field(default=None, ge=0, le=5)
    option_index: int | None = Field(default=None, ge=0, le=4)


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


class ListeningQuestion(Question):
    evidence: str = Field(min_length=1, max_length=1500)
    option_feedback: list[str] = Field(min_length=2, max_length=5)

    @model_validator(mode='after')
    def feedback_for_each_choice(self):
        if len(self.option_feedback) != len(self.options) or any(not x.strip() for x in self.option_feedback):
            raise ValueError('Each choice needs a short explanation')
        return self


class ListeningQuestions(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    questions: list[ListeningQuestion] = Field(min_length=4, max_length=4)


class ListeningMaterial(ListeningQuestions):
    passage: str = Field(min_length=1, max_length=15000)


class ListeningPassage(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    passage: str = Field(min_length=1, max_length=15000)


class ListeningQuestionReference(BaseModel):
    question: str = Field(min_length=1, max_length=1500)
    options: list[str] = Field(min_length=2, max_length=5)
    answer: int = Field(ge=0)
    explanation: str = Field(min_length=1, max_length=2000)
    option_feedback: list[str] = Field(min_length=2, max_length=5)
    evidence_sentence: int = Field(ge=1)


class ListeningQuestionReferences(BaseModel):
    questions: list[ListeningQuestionReference] = Field(min_length=4, max_length=4)


class SoundMaterial(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    passage: str = Field(min_length=1, max_length=3000)
    questions: list[Question] = Field(default_factory=list, max_length=0)
    focus_note: str = Field(default='', max_length=1000)


class SoundMaterialReview(BaseModel):
    valid: bool
    issues: list[str] = Field(default_factory=list, max_length=3)


class SoundObservation(BaseModel):
    quote: str = Field(min_length=1, max_length=500)
    explanation: str = Field(min_length=1, max_length=1000)
    practice: str = Field(min_length=1, max_length=1000)


class SoundFeedback(BaseModel):
    status: Literal['reviewed', 'uncertain', 'record_again']
    summary: str = Field(min_length=1, max_length=1500)
    transcript: str = Field(default='', max_length=4000)
    observations: list[SoundObservation] = Field(default_factory=list, max_length=3)
    next_step: str = Field(min_length=1, max_length=1000)


class SoundFeedbackReview(SoundFeedback):
    valid: bool


class WritingTask(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    prompt: str = Field(min_length=1, max_length=4000)
    requirements: list[str] = Field(min_length=1, max_length=8)

    @field_validator('title', 'prompt', 'requirements')
    @classmethod
    def meaningful_text(cls, value):
        values = value if isinstance(value, list) else [value]
        if any(not text.strip() for text in values) or len(set(values)) != len(values):
            raise ValueError('Empty or duplicated task text')
        return value


class NewWritingTask(WritingTask):
    audience: str = Field(min_length=1, max_length=500)
    purpose: str = Field(min_length=1, max_length=1000)
    guiding_questions: list[str] = Field(min_length=2, max_length=3)
    min_words: int = Field(ge=10, le=2000)
    max_words: int = Field(ge=10, le=2000)
    length_requirement: str = Field(min_length=1, max_length=1500)

    @model_validator(mode='after')
    def coherent_task(self):
        if (self.min_words > self.max_words or self.length_requirement not in self.requirements
                or not self.audience.strip() or not self.purpose.strip()
                or any(not question.strip() for question in self.guiding_questions)):
            raise ValueError('Invalid task details')
        return self


class Feedback(BaseModel):
    summary: str = Field(min_length=1, max_length=3000)
    strengths: list[str] = Field(max_length=5)
    improvements: list[str] = Field(max_length=5)
    revision: str = Field(default='', max_length=20000)


class RequirementAssessment(BaseModel):
    requirement: str = Field(min_length=1, max_length=1500)
    status: Literal['met', 'missing', 'uncertain']
    evidence: str = Field(default='', max_length=2000)
    explanation: str = Field(min_length=1, max_length=1500)


class WritingCorrection(BaseModel):
    quote: str = Field(min_length=1, max_length=1500)
    suggestion: str = Field(min_length=1, max_length=1500)
    explanation: str = Field(min_length=1, max_length=1500)
    kind: Literal['error', 'style']


class WritingFeedback(Feedback):
    requirements: list[RequirementAssessment] = Field(default_factory=list, max_length=8)
    corrections: list[WritingCorrection] = Field(default_factory=list, max_length=3)


class WritingAudit(WritingFeedback):
    valid: bool
    revision_faithful: Literal['preserved', 'changed', 'uncertain']


class LanguageNote(BaseModel):
    kind: Literal['minor', 'major', 'good', 'excellent']
    quote: str = Field(max_length=500)
    explanation: str = Field(max_length=1500)
    suggestion: str = Field(default='', max_length=500)


class Reply(BaseModel):
    notes: list[LanguageNote] = Field(default_factory=list, max_length=4)
    reply: str = Field(min_length=1, max_length=5000)
    correction: str = Field(default='', max_length=3000)


class ChatEvidence(BaseModel):
    message_id: str = Field(min_length=1, max_length=100)
    quote: str = Field(min_length=1, max_length=1500)
    explanation: str = Field(min_length=1, max_length=1500)
    suggestion: str = Field(default='', max_length=1500)
    kind: Literal['error', 'style', 'strength']


class ChatFeedback(Feedback):
    title: str = Field(min_length=1, max_length=80)
    evidence: list[ChatEvidence] = Field(default_factory=list, max_length=6)
    next_step: str = Field(min_length=1, max_length=1500)


class ChatAudit(ChatFeedback):
    valid: bool


class ChatSelection(BaseModel):
    message_id: str = Field(min_length=1, max_length=100)
    selection: str = Field(min_length=1, max_length=500)
    start: int = Field(ge=0)
    end: int = Field(ge=1)
    message_revision: int | None = Field(default=None, ge=1)
