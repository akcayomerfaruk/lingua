import { isJava } from './backend'
import { api, ApiError } from './client'
import { javaLearningPathApi } from './java/lessons'
import { LESSON_GENERATION_TIMEOUT_MS } from './lessonTimeout'
import { backendUrl } from './practice'

export interface LessonIssue {
  kind: 'meaning' | 'grammar' | 'spelling' | 'focus'; severity: 'note' | 'error'
  original: string; replacement: string; explanation: string
}
export interface LessonFeedback {
  verdict: string; explanation: string; expected?: string; corrected?: string
  checks?: {meaning: string; grammar: string; focus: string}; issues?: LessonIssue[]
}
export interface ContextLesson {
  id: number; word_id: number | null; topic_id: number | null; stage: number; revision: number; next_review: string | null; review_stage: number
  content: {version?: number; content_policy?: number; kind?: string; term: string; meaning: string; part_of_speech: string; level?: string; phonetic?: string; phonetic_native?: string; pronunciation_note?: string; note?: string; teaching?: {overview: string; patterns: {form: string; explanation: string}[]; usage_note: string; common_mistake: string}; examples?: {sentence: string; translation: string; collocation: string}[]}
  feedback: LessonFeedback | null
  exercise?: {question_id?: string; translation: string; hint: string | null; hint_steps?: string[]; hint_note?: string; revealed: string | null; tokens: string[]; result?: {verdict: string; answer: string; token_indexes: number[]} | null} | null
  progress?: number[]
  development_stage_switch?: boolean
  mistakes?: number
  completed?: boolean
  retry?: {hint: string; kind: LessonIssue['kind']} | null
  recall_correct?: number; recall_attempts?: number; assisted?: number
  hints_used?: number | null; answers_revealed?: number | null; content_upgrade_pending?: boolean
  practice_pending?: boolean; attempt_id?: string
}
const path = (id: number) => `/languages/${id}/learning-path`
export function lessonErrorCode(cause: unknown) {
  return cause instanceof ApiError ? cause.code ?? 'provider_unavailable' : 'provider_unavailable'
}
export type AgendaGroup = 'word_review' | 'topic_review' | 'word_learning' | 'topic_learning'
export interface AgendaPage {items: {id: number; title: string; detail: string | null; level: string | null; next_review: string | null}[]; total: number; page: number; page_size: number}
const pythonLearningPathApi = {
  agenda: (id: number, group: AgendaGroup, day: string, page: number, pageSize = 5) => api.get<AgendaPage>(`${path(id)}/agenda?${new URLSearchParams({group, day, page: String(page), page_size: String(pageSize)})}`),
  lessons: (id: number) => api.get<ContextLesson[]>(`${path(id)}/lessons`),
  create: (id: number, body: {word_id?: number; topic_id?: number; new_attempt?: boolean; text_model?: string}) => api.post<ContextLesson>(`${path(id)}/lessons`, body, LESSON_GENERATION_TIMEOUT_MS),
  lesson: (id: number, lesson: number) => api.get<ContextLesson>(`${path(id)}/lessons/${lesson}`),
  open: (id: number, lesson: number, options: {new_attempt?: boolean; refresh_content?: boolean; text_model?: string} = {}): Promise<ContextLesson> => api.post<ContextLesson>(`${path(id)}/lessons/${lesson}/open`, options, LESSON_GENERATION_TIMEOUT_MS),
  /** The current state of a lesson that changed elsewhere; the attempt goes on. */
  reopen: (id: number, lesson: ContextLesson) => pythonLearningPathApi.open(id, lesson.id),
  action: (id: number, lesson: ContextLesson, action: string, answer = '', token_indexes?: number[], options: {requestId?: string; model?: string} = {}) =>
    api.post<ContextLesson>(`${path(id)}/lessons/${lesson.id}/actions`, {
      revision: lesson.revision, request_id: options.requestId ?? crypto.randomUUID(), action, answer, token_indexes, text_model: options.model,
    }, ['prepare', 'next', 'replace'].includes(action) ? LESSON_GENERATION_TIMEOUT_MS : undefined),
  speech: async (id: number, text: string) => {
    const result = await fetch(`${backendUrl}${path(id)}/speech`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text})})
    if (!result.ok) throw new Error('audio_unavailable')
    return result.blob()
  },
}

export type LearningPathApi = typeof pythonLearningPathApi
export const learningPathApi: LearningPathApi = isJava ? javaLearningPathApi : pythonLearningPathApi
