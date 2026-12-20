import type { Label, Language, LanguageBrief, LearningStatus, Topic, Word, WordLevel } from '../../types'
import type { LabelScope } from '../labels'

/** Shapes the Java backend sends, and their translation to the ones the pages use. */

export interface JavaLanguage { code: string; name: string; native_name: string }

export interface JavaNotebook {
  id: number
  target_language: JavaLanguage
  native_language: JavaLanguage
  helper_languages: JavaLanguage[]
  color: Language['color']
  created_at: string
}

export interface JavaLabel { id: number; scope: LabelScope; name: string; color: string | null }

export interface JavaPage<T> { items: T[]; page: number; page_size: number; total: number; total_pages: number }

type JavaEntry = { uid: string; version: number; labels: JavaLabel[]; learning_status: LearningStatus }

export type JavaWord = Omit<Word, 'course_id' | 'meanings' | 'labels' | 'review_retry_anchor_date' | 'version'>
  & JavaEntry & { meanings: Record<string, string> }

export type JavaTopic = JavaEntry & {
  id: number; title: string; description: string | null; level: WordLevel | null; review_stage: number
  next_review_date: string | null; learned_at: string | null; created_at: string
}

// The pages identify languages by number, the Java backend by code. The numbers live in this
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

export function toLanguage(language: JavaLanguage): LanguageBrief {
  return {...language, id: languageId(language.code)}
}

export function toCourse(notebook: JavaNotebook): Language {
  const target = toLanguage(notebook.target_language)
  return {
    id: notebook.id, color: notebook.color, created_at: notebook.created_at,
    code: target.code, name: target.name, native_name: target.native_name,
    target_language: target, native_language: toLanguage(notebook.native_language),
    helper_languages: notebook.helper_languages.map(toLanguage),
  }
}

export function toLabel(courseId: number, label: JavaLabel): Label {
  return {...label, course_id: courseId}
}

export function toWord(courseId: number, word: JavaWord): Word & { uid: string } {
  return {
    ...word, course_id: courseId, review_retry_anchor_date: null,
    labels: word.labels.map(label => toLabel(courseId, label)),
    meanings: Object.entries(word.meanings).map(([code, value]) => ({language_id: languageId(code), value})),
  }
}

export function toTopic(courseId: number, topic: JavaTopic): Topic & { uid: string } {
  const {learning_status, labels, ...rest} = topic
  return {...rest, course_id: courseId, status: learning_status, labels: labels.map(label => toLabel(courseId, label))}
}

/** For calls the Java backend has no answer to; `features` hides what would trigger them. */
export function notAvailable(): Promise<never> {
  return Promise.reject(new Error('Not available with this backend'))
}
