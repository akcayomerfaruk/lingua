// What the pages work with.

export interface LanguageBrief {
  id: number
  code: string
  name: string
  native_name: string
}

// A notebook: a target language, a native language and helper languages. Several notebooks can
// have the same target language, so the id tells them apart, not the code.
export interface Language {
  color: 'sage' | 'sand' | 'blue' | 'clay'
  id: number
  code: string
  name: string
  native_name: string
  created_at: string
  target_language: LanguageBrief
  native_language: LanguageBrief
  helper_languages: LanguageBrief[]
}

export type EntryKind = 'word' | 'topic'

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
  status: TopicStatus
  version?: number
  created_at: string
}

export interface Label {
  id: number
  course_id: number
  scope: 'word' | 'topic'
  name: string
  color: string | null
}

export interface DailyStat {
  practiced: number
  day: string // YYYY-MM-DD, in local time
  learned: number
  reviewed: number
}
/** A word or topic in the list of one day. */
export interface DayEntry {
  id: number
  title: string
  detail: string | null
  level: WordLevel | null
  part?: string | null
}
/** One thing done on a day: an entry studied, or a practice such as "reading". */
export type DayEvent = { at: string } & (
  | { act: 'learned' | 'reviewed'; kind: 'word' | 'topic'; entry: DayEntry }
  | { act: 'practiced'; mode: string }
)
export interface DailyActivity {
  day: string
  /** In the order they happened. */
  events: DayEvent[]
}

export type LearningStatus = 'new' | 'learning' | 'reviewing' | 'learned'
export type WordLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

interface WordMeaning {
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
  learned_at: string | null
  created_at: string
  updated_at: string
  version?: number
}

export type EntrySort =
  'created_desc' | 'created_asc' | 'term_asc' | 'term_desc' | 'level_asc' | 'level_desc'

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
