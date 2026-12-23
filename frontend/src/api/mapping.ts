import type {
  Label,
  Language,
  LanguageBrief,
  LearningStatus,
  Topic,
  Word,
  WordLevel,
} from '../types'
import type { LabelScope } from './labels'

/** Shapes the server sends, and their translation to the ones the pages use. */

export interface ServerLanguage {
  code: string
  name: string
  native_name: string
}

export interface ServerNotebook {
  id: number
  target_language: ServerLanguage
  native_language: ServerLanguage
  helper_languages: ServerLanguage[]
  color: Language['color']
  created_at: string
}

export interface ServerLabel {
  id: number
  scope: LabelScope
  name: string
  color: string | null
}

export interface ServerPage<T> {
  items: T[]
  page: number
  page_size: number
  total: number
  total_pages: number
}

type ServerEntry = {
  uid: string
  version: number
  labels: ServerLabel[]
  learning_status: LearningStatus
}

export type ServerWord = Omit<Word, 'course_id' | 'meanings' | 'labels' | 'version'> &
  ServerEntry & { meanings: Record<string, string> }

export type ServerTopic = ServerEntry & {
  id: number
  title: string
  description: string | null
  level: WordLevel | null
  review_stage: number
  next_review_date: string | null
  learned_at: string | null
  created_at: string
}

// The pages identify languages by number, the server by code. The numbers live in this
// page only; nothing stores or sends them.
const codes: string[] = []

export function languageId(code: string): number {
  const known = codes.indexOf(code)
  return known >= 0 ? known + 1 : codes.push(code)
}

export function languageCode(id: number): string {
  const code = codes[id - 1]
  if (!code) throw new Error(`Unknown language id ${id}`)
  return code
}

export function toLanguage(language: ServerLanguage): LanguageBrief {
  return { ...language, id: languageId(language.code) }
}

export function toCourse(notebook: ServerNotebook): Language {
  const target = toLanguage(notebook.target_language)
  return {
    id: notebook.id,
    color: notebook.color,
    created_at: notebook.created_at,
    code: target.code,
    name: target.name,
    native_name: target.native_name,
    target_language: target,
    native_language: toLanguage(notebook.native_language),
    helper_languages: notebook.helper_languages.map(toLanguage),
  }
}

export function toLabel(courseId: number, label: ServerLabel): Label {
  return { ...label, course_id: courseId }
}

export function toWord(courseId: number, word: ServerWord): Word & { uid: string } {
  return {
    ...word,
    course_id: courseId,
    labels: word.labels.map((label) => toLabel(courseId, label)),
    meanings: Object.entries(word.meanings).map(([code, value]) => ({
      language_id: languageId(code),
      value,
    })),
  }
}

export function toTopic(courseId: number, topic: ServerTopic): Topic & { uid: string } {
  const { learning_status, labels, ...rest } = topic
  return {
    ...rest,
    course_id: courseId,
    status: learning_status,
    labels: labels.map((label) => toLabel(courseId, label)),
  }
}
