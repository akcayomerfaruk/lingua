import { api } from './client'
import { backendUrl } from './practice'

export interface ContextLesson {
  id: number; word_id: number | null; topic_id: number | null; stage: number; revision: number; next_review: string | null; review_stage: number
  content: {version?: number; kind?: string; term: string; meaning: string; part_of_speech: string; level?: string; phonetic?: string; phonetic_native?: string; pronunciation_note?: string; note?: string; examples?: {sentence: string; translation: string; collocation: string}[]}
  feedback: {verdict: string; explanation: string; expected?: string} | null
  exercise?: {translation: string; hint: string | null; revealed: string | null; tokens: string[]} | null
  progress?: number[]
  development_stage_switch?: boolean
  mistakes?: number
  retreat_days?: number
  recall_correct?: number; recall_attempts?: number; assisted?: number
}
const path = (id: number) => `/languages/${id}/learning-path`
export type AgendaGroup = 'word_review' | 'topic_review' | 'word_learning' | 'topic_learning'
export interface AgendaPage {items: {id: number; title: string; detail: string | null; level: string | null; next_review: string | null}[]; total: number; page: number; page_size: number}
export const learningPathApi = {
  agenda: (id: number, group: AgendaGroup, day: string, page: number, pageSize = 5) => api.get<AgendaPage>(`${path(id)}/agenda?${new URLSearchParams({group, day, page: String(page), page_size: String(pageSize)})}`),
  lessons: (id: number) => api.get<ContextLesson[]>(`${path(id)}/lessons`),
  create: (id: number, body: {word_id?: number; topic_id?: number}) => api.post<ContextLesson>(`${path(id)}/lessons`, body),
  lesson: (id: number, lesson: number) => api.get<ContextLesson>(`${path(id)}/lessons/${lesson}`),
  open: (id: number, lesson: number) => api.post<ContextLesson>(`${path(id)}/lessons/${lesson}/open`, {}),
  action: (id: number, lesson: ContextLesson, action: string, answer = '', token_indexes?: number[]) => api.post<ContextLesson>(`${path(id)}/lessons/${lesson.id}/actions`, {revision: lesson.revision, request_id: crypto.randomUUID(), action, answer, token_indexes}),
  speech: async (id: number, text: string) => {
    const result = await fetch(`${backendUrl}${path(id)}/speech`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text})})
    if (!result.ok) throw new Error('audio_unavailable')
    return result.blob()
  },
}
