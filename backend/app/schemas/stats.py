from datetime import date

from pydantic import BaseModel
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

    learned_topics: list[TopicRead] = []
    reviewed_topics: list[TopicRead] = []
    practice_modes: list[str] = []
