import type { EntryKind } from '../types'
import { api, ApiError } from './client'
import { LESSON_GENERATION_TIMEOUT_MS } from './lessonTimeout'

export interface LessonIssue {
  kind: 'meaning' | 'grammar' | 'spelling' | 'focus'
  severity: 'note' | 'error'
  original: string
  replacement: string
  explanation: string
}
/** `quote` stands in the right sentence and shows what `name` is about. */
export interface LessonSuggestion {
  kind: EntryKind
  name: string
  quote: string
}
export type LessonStage = 'learn' | 'arrange' | 'write' | 'done'
/** A question that has not been left yet. */
export interface LessonQuestion {
  /** Changes with every new question. */
  id: string
  translation: string
  tokens: string[]
  hints_used: number
  hints_left: number
  /** When arranging: the words in place after the last hint, as positions in `tokens`. */
  placed: number[]
  /** When writing: the parts in order; `text` is null while closed, `gap` marks the studied word. */
  hint: { parts: { meaning: string; text: string | null; gap: boolean | null }[] } | null
  revealed: string | null
  /** `right` holds the words that stand right from the beginning on, as positions in `tokens`. */
  retry: { hint: string; kind: LessonIssue['kind']; right: number[] } | null
  /** Why the last answer changed nothing. */
  uncounted: 'unclear' | 'other_language' | null
  result: {
    answer: string
    judgement: {
      verdict: string
      explanation: string
      corrected?: string
      issues?: LessonIssue[]
      suggestions?: LessonSuggestion[]
    }
    expected: string
    /** The sentence behind the question, unless something else already shows it. */
    another: string
  } | null
}
export interface Lesson {
  id: number
  kind: EntryKind
  entry_id: number
  version: number
  attempt_id: string
  exercises_ready: boolean
  term: string
  meaning: string | null
  part_of_speech: string | null
  level: string | null
  phonetic: string | null
  phonetic_native: string | null
  pronunciation_note: string | null
  next_review_date: string | null
  stage: LessonStage
  completed: boolean
  progress: {
    arranged: number
    written: number
    mistakes: number
    hints_used: number
    answers_revealed: number
    recall_correct: number
    recall_attempts: number
  }
  /** Like the examples only sent while reading. */
  teaching: {
    overview: string
    patterns: { form: string; explanation: string }[]
    usage_note: string
    common_mistake: string
  } | null
  examples: { sentence: string; translation: string; collocation: string }[] | null
  exercise: LessonQuestion | null
  /** What was being answered when the daily limit stopped the lesson. */
  pause: { answer: string; order: number[] } | null
}
export type LessonAction = 'next' | 'restart' | 'answer' | 'hint' | 'reveal'
export interface LessonInput {
  answer?: string
  /** Positions of the given words; for a hint those already placed. */
  order?: number[]
  /** The sentence part a hint should open. */
  part?: number
}
export function lessonErrorCode(cause: unknown) {
  return cause instanceof ApiError ? (cause.code ?? 'provider_unavailable') : 'provider_unavailable'
}
export type AgendaGroup = 'word_review' | 'topic_review' | 'word_learning' | 'topic_learning'
export interface AgendaPage {
  items: {
    id: number
    title: string
    detail: string | null
    level: string | null
    next_review: string | null
  }[]
  total: number
  page: number
  page_size: number
}

const path = (courseId: number) => `/api/notebooks/${courseId}`

type LessonEntry = { word_id: number } | { topic_id: number }

function open(
  courseId: number,
  entry: LessonEntry,
  options: { new_attempt?: boolean; model?: string } = {},
) {
  return api.post<Lesson>(
    `${path(courseId)}/lessons`,
    { ...entry, ...options },
    LESSON_GENERATION_TIMEOUT_MS,
  )
}

const entryOf = ({ kind, entry_id }: Lesson): LessonEntry =>
  kind === 'word' ? { word_id: entry_id } : { topic_id: entry_id }

interface ServerAgendaItem {
  id: number
  name: string
  detail: string | null
  level: string | null
  next_review_date: string | null
}
type ServerAgenda = Record<AgendaGroup, { total: number; first: ServerAgendaItem | null }>

// One answer holds all four groups of the "today" page, so requests made together share it.
const agendas = new Map<number, Promise<ServerAgenda>>()

function readAgenda(courseId: number): Promise<ServerAgenda> {
  const running = agendas.get(courseId)
  if (running) return running
  const agenda = api
    .get<ServerAgenda>(`${path(courseId)}/agenda`)
    .finally(() => agendas.delete(courseId))
  agendas.set(courseId, agenda)
  return agenda
}

export const learningPathApi = {
  agenda: async (courseId: number, group: AgendaGroup): Promise<AgendaPage> => {
    const { total, first } = (await readAgenda(courseId))[group]
    return {
      total,
      page: 1,
      page_size: 1,
      items: first
        ? [
            {
              id: first.id,
              title: first.name,
              detail: first.detail,
              level: first.level,
              next_review: first.next_review_date,
            },
          ]
        : [],
    }
  },
  open,
  /** Opens the entry of a lesson known only by its number. */
  openAgain: async (
    courseId: number,
    lessonId: number,
    options: { new_attempt?: boolean; model?: string },
  ) =>
    open(
      courseId,
      entryOf(await api.get<Lesson>(`${path(courseId)}/lessons/${lessonId}`)),
      options,
    ),
  /** The current state of a lesson that changed elsewhere; the attempt goes on. */
  refresh: (courseId: number, lesson: Lesson) => open(courseId, entryOf(lesson)),
  prepare: (courseId: number, lesson: Lesson, model?: string) =>
    api.post<Lesson>(
      `${path(courseId)}/lessons/${lesson.id}/exercises`,
      { attempt_id: lesson.attempt_id, model },
      LESSON_GENERATION_TIMEOUT_MS,
    ),
  act: (
    courseId: number,
    lesson: Lesson,
    {
      action,
      input: { answer, order, part },
      requestId,
      model,
    }: { action: LessonAction; input: LessonInput; requestId: string; model?: string },
  ) =>
    api.post<Lesson>(
      `${path(courseId)}/lessons/${lesson.id}/actions`,
      {
        request_id: requestId,
        version: lesson.version,
        action,
        model,
        answer,
        token_order: order,
        part,
      },
      LESSON_GENERATION_TIMEOUT_MS,
    ),
}
