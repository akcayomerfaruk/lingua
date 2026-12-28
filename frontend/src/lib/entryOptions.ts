import type { EntrySort, LearningStatus, WordLevel } from '../types'

export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'article',
  'numeral',
] as const

export const LEVELS: readonly WordLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

export const LEARNING_STATUSES: readonly LearningStatus[] = [
  'new',
  'learning',
  'reviewing',
  'learned',
]

export const ENTRY_SORTS: readonly EntrySort[] = [
  'created_asc',
  'created_desc',
  'term_asc',
  'term_desc',
  'level_asc',
  'level_desc',
]
