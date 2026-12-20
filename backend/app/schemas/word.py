from datetime import date, datetime
from typing import Literal, Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator, Field

from app.schemas.label import LabelRead

LearningStatus = Literal["new", "learning", "reviewing", "learned"]
WordLevel = Literal["A1", "A2", "B1", "B2", "C1", "C2"]
WordSort = Literal[
    "created_desc",
    "created_asc",
    "term_asc",
    "term_desc",
    "level_asc",
    "level_desc",
]


class WordMeaningIn(BaseModel):
    language_id: int = Field(gt=0)
    value: str | None = None


class WordMeaningRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    language_id: int
    value: str


class WordBase(BaseModel):
    term: str
    lexical_kind: Literal['word','phrase'] = 'word'
    phonetic: str | None = None
    phonetic_native: str | None = None
    pronunciation_note_native: str | None = None
    part_of_speech: str | None = None
    level: WordLevel | None = None
    definition_target: str | None = None
    example_sentence: str | None = None
    example_translation: str | None = None
    synonyms: str | None = None
    antonyms: str | None = None
    word_family: str | None = None


NotebookTerm = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
WordPart = Literal['noun','verb','adjective','adverb','pronoun','preposition','conjunction','interjection','article','numeral']

class WordCreate(WordBase):
    term: NotebookTerm
    part_of_speech: WordPart | None = None
    # Anlamlar: ana dil + yardimci diller (language_id'ye gore). Bos value'lar atlanir.
    meanings: list[WordMeaningIn] = []
    label_ids: list[int] = Field(default_factory=list)


class WordUpdate(BaseModel):
    study_progress: Literal["preserve", "reset"] | None = None
    # Hepsi opsiyonel; gonderilmeyen alana dokunulmaz, acikca null gelen alan temizlenir.
    term: NotebookTerm | None = None
    phonetic: str | None = None
    phonetic_native: str | None = None
    pronunciation_note_native: str | None = None
    part_of_speech: WordPart | None = None
    level: WordLevel | None = None
    definition_target: str | None = None
    example_sentence: str | None = None
    example_translation: str | None = None
    synonyms: str | None = None
    antonyms: str | None = None
    word_family: str | None = None
    # meanings gonderilirse mevcut anlamlar tamamen bununla degistirilir.
    meanings: list[WordMeaningIn] | None = None
    label_ids: list[int] | None = None



    @field_validator("term", "meanings", "label_ids")
    @classmethod
    def nonnull_term(cls, value):
        if value is None:
            raise ValueError("field cannot be null")
        return value


class WordRead(WordBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: int
    meanings: list[WordMeaningRead] = []
    labels: list[LabelRead] = []
    learning_status: LearningStatus
    review_stage: int
    next_review_date: date | None
    review_retry_anchor_date: date | None
    learned_at: datetime | None
    review_completed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class WordCreated(WordRead):
    uid: str


class WordListItem(BaseModel):
    """Kelime yonetim listesinin sabit yukseklikli satiri icin hafif DTO."""

    id: int
    term: str
    lexical_kind: Literal['word','phrase'] = 'word'
    primary_meaning: str | None = None
    phonetic: str | None = None
    phonetic_native: str | None = None
    part_of_speech: str | None = None
    level: WordLevel | None = None
    learning_status: LearningStatus
    next_review_date: date | None = None
    labels: list[LabelRead] = []


class WordPage(BaseModel):
    items: list[WordListItem]
    page: int
    page_size: Literal[5, 10, 25, 50, 100]
    total: int
    total_pages: int


class WordCounts(BaseModel):
    total: int
    new: int
    learning: int
    reviewing: int
    learned: int


class WordSuggestRequest(BaseModel):
    term: str


class WordSense(BaseModel):
    part_of_speech: str | None = None
    # language_id -> anlam metni (frontend dogru anlam kutusuna yazsin diye).
    meanings: dict[int, str] = {}


class WordSuggestResponse(BaseModel):
    # Kelimenin en yaygin anlamlari (en fazla 5); kullanici hangisini istedigini secer.
    senses: list[WordSense] = []
    model: str | None = None
    source: str | None = None


class WordSuggestDetailsRequest(BaseModel):
    term: str
    part_of_speech: str | None = None
    meaning: str


class WordSuggestDetailsResponse(BaseModel):
    part_of_speech: str | None = None
    phonetic: str | None = None
    phonetic_native: str | None = None
    pronunciation_note_native: str | None = None
    level: WordLevel | None = None
    definition_target: str | None = None
    example_sentence: str | None = None
    example_translation: str | None = None
    synonyms: str | None = None
    antonyms: str | None = None
    word_family: str | None = None
    model: str | None = None
    source: str | None = None


class WordStatusUpdate(BaseModel):
    status: LearningStatus


class WordReviewRequest(BaseModel):
    result: Literal["known", "forgot"]


class WordImportRow(WordBase):
    # CSV imports use the batch label; form label assignments are a separate contract.
    part_of_speech: WordPart | None = None
    meanings: list[WordMeaningIn] = Field(default_factory=list)
    # Blank rows are reported individually by the batch importer.
    term: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
    # 'create' -> yeni kelime; 'replace' -> replace_word_id'deki kelimenin uzerine yaz.
    action: Literal["create", "replace"] = "create"
    replace_word_id: int | None = None


class WordImportRequest(BaseModel):
    study_progress: Literal["preserve", "reset"] | None = None
    rows: list[WordImportRow]
    # Tum partiye uygulanacak tek etiket (dosya adindan turetilir). Yoksa etiket atanmaz.
    label_name: str | None = None
    # Sadece etiket YENI olusturulursa kullanilir (frontend kendi paletinden gonderir).
    label_color: str | None = None


class WordImportRowError(BaseModel):
    row: int
    message: str


class WordImportResult(BaseModel):
    created: int
    replaced: int
    errors: list[WordImportRowError]
    label: LabelRead | None = None
