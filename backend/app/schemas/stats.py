from datetime import date, datetime

from pydantic import BaseModel, Field
from app.schemas.word import WordRead
from app.schemas.topic import TopicRead


class DailyStat(BaseModel):
    day: date
    learned: int  # o gun ogrenilen kelime sayisi
    practiced: int = 0
    reviewed: int  # o gun tekrar edilen benzersiz kelime sayisi


class DailyActivity(BaseModel):
    day: date
    learned_words: list[WordRead]
    reviewed_words: list[WordRead]
    learned_word_times: dict[int, datetime] = Field(default_factory=dict)
    reviewed_word_times: dict[int, datetime] = Field(default_factory=dict)

    learned_topics: list[TopicRead] = []
    reviewed_topics: list[TopicRead] = []
    learned_topic_times: dict[int, datetime] = Field(default_factory=dict)
    reviewed_topic_times: dict[int, datetime] = Field(default_factory=dict)
    practice_modes: list[str] = []
