import { api } from './client'

export type ReadingKind = 'word' | 'phrase' | 'topic'
export interface ReadingQuestion { question: string; options: string[] }
export interface ReadingResult extends ReadingQuestion { answer: number; selected: number; correct: boolean; explanation: string; evidence: string }
export interface ReadingSelection { selection: string; start: number; end: number }
export interface ReadingCandidate {
  explanation: string; kind: ReadingKind; reliable: boolean; term: string; meaning: string;
  description: string; example: string; translation: string; level: string; part_of_speech: string;
  token: string | null; existing_id: number | null;
  usage?: string;
  reason?: 'incomplete_selection' | 'kind_mismatch' | 'uncertain_selection' | 'unsupported_kind' | 'insufficient_context';
  details?: { phonetic: string; phonetic_native: string; pronunciation_note_native: string }
}
export interface ReadingRevision {term:string; meaning:string; description:string; level:string}
export interface ReadingArchiveInput {
  title: string
  passage: string
  source: 'generate' | 'own'
  level?: string
  question_token?: string
  selections: (number | null)[]
  graded: boolean
}
export interface ReadingHistoryItem {
  run_id: string
  title: string
  level: string | null
  word_count: number
  question_count: number
  correct_count: number | null
  finished_at: string
}
export interface ArchivedReading {
  run_id: string
  title: string
  passage: string
  level: string | null
  finished_at: string
  questions: ReadingQuestion[]
  selections: (number | null)[]
  results: ReadingResult[]
}
const path = (id: number) => `/languages/${id}/reading`
export const readingApi = {
  finish: (id: number, runId: string, archive?:ReadingArchiveInput) =>
    api.post<{completed:boolean; archived?:boolean}>(`${path(id)}/finish`, {run_id: runId, archive}),
  history: (id:number, search:string, page:number, signal:AbortSignal) =>
    api.get<{items:ReadingHistoryItem[]; page:number; total_pages:number}>(`${path(id)}/history?${new URLSearchParams({q:search,page:String(page)})}`, signal),
  openHistory: (id:number, runId:string, signal:AbortSignal) => api.get<ArchivedReading>(`${path(id)}/history/${encodeURIComponent(runId)}`,signal),
  answerHistory: (id:number, runId:string, answers:(number | null)[]) => api.post<{results:ReadingResult[]}>(`${path(id)}/history/${runId}/answers`,{answers}),
  deleteHistory: (id:number, runId:string) => api.delete<void>(`${path(id)}/history/${runId}`),
  passage: (id: number, data: Record<string, unknown>) => api.post<{title: string; passage: string; level: string}>(`${path(id)}/passage`, data),
  questions: (id: number, passage: string) => api.post<{questions: ReadingQuestion[]; token: string}>(`${path(id)}/questions`, {passage}),
  answers: (id: number, token: string, answers: (number | null)[]) => api.post<{results: ReadingResult[]}>(`${path(id)}/answers`, {token, answers}),
  explain: (id: number, passage: string, selection: ReadingSelection, kind?: ReadingKind) => api.post<ReadingCandidate>(`${path(id)}/explain`, {passage, ...selection, kind}),
  save: (id: number, tokens: string[]) => api.post<{saved: {kind: ReadingKind; id: number}[]}>(`${path(id)}/save`, {tokens}),
  prepare: (id: number, token: string) => api.post<ReadingCandidate>(`${path(id)}/prepare`, {token}),
  revise: (id: number, token:string, changes:ReadingRevision) => api.post<ReadingCandidate>(`${path(id)}/revise`, {token,...changes}),
}
