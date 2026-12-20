// Backend Pydantic semalariyla es TS tipleri.

export interface LanguageBrief {
  id: number
  code: string
  name: string
  native_name: string
}

// Bir kurs (ogrenme kurulumu): hedef dil + ana dil + yardimci diller.
// Ayni hedef dil icin birden fazla kurs olabilir (id ile ayirt edilir, code ile degil).
export interface Language {
  color: 'sage' | 'sand' | 'blue' | 'clay'
  id: number
  code: string
  name: string
  native_name: string
  order_index: number
  created_at: string
  target_language: LanguageBrief
  native_language: LanguageBrief
  helper_languages: LanguageBrief[]
}

export type TopicStatus = 'new' | 'learning' | 'reviewing' | 'learned'

export interface Topic {
  labels: Label[]
  review_stage: number
  next_review_date: string | null
  learned_at: string | null
  id: number
  course_id: number
  title: string
  description: string | null
    level: WordLevel | null
  order_index: number
  status: TopicStatus
  completed_at: string | null
  created_at: string
}

export interface Label {
  id: number
  course_id: number
    scope: 'word' | 'topic'
  name: string
  color: string | null
  order_index: number
  created_at: string
}

export interface DailyStat {
  practiced: number
  day: string // YYYY-MM-DD (yerel gun)
  learned: number
  reviewed: number
}
export interface DailyActivity {
  day: string
  learned_words: Word[]
  reviewed_words: Word[]
  learned_word_times?: Record<number, string>
  reviewed_word_times?: Record<number, string>
  learned_topics: Topic[]
  reviewed_topics: Topic[]
  learned_topic_times?: Record<number, string>
  reviewed_topic_times?: Record<number, string>
  practice_modes: string[]
}

export type LearningStatus = 'new' | 'learning' | 'reviewing' | 'learned'
export type WordLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

export interface WordMeaning {
  language_id: number
  value: string
}

export interface Word {
  lexical_kind?: 'word' | 'phrase'
  id: number
  course_id: number
  term: string
  phonetic: string | null
  phonetic_native: string | null
  pronunciation_note_native: string | null
  part_of_speech: string | null
  level: WordLevel | null
  definition_target: string | null
  example_sentence: string | null
  example_translation: string | null
  synonyms: string | null
  antonyms: string | null
  word_family: string | null
  meanings: WordMeaning[]
  labels: Label[]
  learning_status: LearningStatus
  review_stage: number
  next_review_date: string | null
  review_retry_anchor_date: string | null
  learned_at: string | null
  created_at: string
  updated_at: string
}

export type WordSort =
  | 'created_desc'
  | 'created_asc'
  | 'term_asc'
  | 'term_desc'
  | 'level_asc'
  | 'level_desc'

export interface WordListItem {
  lexical_kind?: 'word' | 'phrase'
  id: number
  term: string
  primary_meaning: string | null
  phonetic: string | null
  phonetic_native: string | null
  part_of_speech: string | null
  level: WordLevel | null
  learning_status: LearningStatus
  next_review_date?: string | null
  labels: Label[]
}

export interface WordPage {
  items: WordListItem[]
  page: number
  page_size: 5 | 10 | 25 | 50 | 100
  total: number
  total_pages: number
}

export interface WordCounts {
  reviewing: number
  total: number
  new: number
  learning: number
  learned: number
}
