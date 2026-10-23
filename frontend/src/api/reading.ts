import { api } from './client'

export type ReadingKind = 'word' | 'phrase' | 'topic'
export interface ReadingQuestion { question: string; options: string[] }
export interface ReadingResult extends ReadingQuestion { answer: number; selected: number; correct: boolean; explanation: string; evidence: string }
export interface ReadingSelection { selection: string; start: number; end: number }
export interface ReadingCandidate {
  explanation: string; kind: ReadingKind; reliable: boolean; term: string; meaning: string;
  description: string; example: string; translation: string; level: string; part_of_speech: string;
  token: string | null; existing_id: number | null;
  reason?: 'incomplete_selection' | 'kind_mismatch' | 'uncertain_selection';
  details?: { phonetic: string; phonetic_native: string; pronunciation_note_native: string }
}
const path = (id: number) => `/languages/${id}/reading`
export const readingApi = {
  finish: (id: number, runId: string) => api.post(`${path(id)}/finish`, {run_id: runId}),
  passage: (id: number, data: Record<string, unknown>) => api.post<{title: string; passage: string; level: string}>(`${path(id)}/passage`, data),
  questions: (id: number, passage: string) => api.post<{questions: ReadingQuestion[]; token: string}>(`${path(id)}/questions`, {passage}),
  answers: (id: number, token: string, answers: number[]) => api.post<{results: ReadingResult[]}>(`${path(id)}/answers`, {token, answers}),
  explain: (id: number, passage: string, selection: ReadingSelection, kind?: ReadingKind) => api.post<ReadingCandidate>(`${path(id)}/explain`, {passage, ...selection, kind}),
  save: (id: number, tokens: string[]) => api.post<{saved: {kind: ReadingKind; id: number}[]}>(`${path(id)}/save`, {tokens}),
  prepare: (id: number, token: string) => api.post<ReadingCandidate>(`${path(id)}/prepare`, {token}),
}
