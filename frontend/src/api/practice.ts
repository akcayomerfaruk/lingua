import { api, ApiError } from './client'

export const modes = ['grammar', 'reading', 'listening', 'speaking', 'chat', 'writing', 'shadowing', 'pronunciation'] as const
export type PracticeMode = typeof modes[number]
export interface Chain { models: string[]; auto_fallback: boolean }
export interface AISettings { text: Chain; live: Chain; speech: Chain; key_configured: boolean; catalog?: Record<'text' | 'live' | 'speech', string[]> }
export interface Feedback { summary: string; strengths: string[]; improvements: string[]; revision: string }
export interface PracticeSession {
  id: number; mode: PracticeMode; status: string; revision: number; has_audio: boolean
  created_at: string; updated_at: string
  state: {
    program?: boolean; kind?: 'learn' | 'review'; assignment?: {title: string; prompt: string}
    level: string; topic: string; words: string[]; topics: string[]; draft: string; input_material: string
    active_model: string | null; live_model?: string; hint?: string; feedback?: Feedback
    explanation?: {term: string; reply: string; correction: string}
    messages: {role: string; text: string; correction?: string; notes?: {kind: string; quote: string; explanation: string; suggestion: string}[]}[]
    versions: {text: string; feedback: Feedback}[]
    material?: {title: string; passage: string; questions: {question: string; options: string[]; answer?: number; explanation?: string; evidence?: string}[]}
    results?: {selected: number; correct: boolean}[]
    selections?: (number | null)[]; audio_position?: number; audio_speed?: number
  }
}
export interface PracticeHistory {id: number; mode: PracticeMode; topic: string; status: string; updated_at: string; archived?: boolean; title?: string; level?: string; has_audio?: boolean; excerpt?: string; correct?: number | null; question_count?: number; created_at?: string}
export interface PracticeHistoryPage {items: PracticeHistory[]; total: number; page: number; page_size: number}
export interface PracticeHistoryQuery {
  page: number; pageSize: number; search: string; statuses: string[]; modes: PracticeMode[]; sort: 'newest' | 'oldest'
}
// Content exists only in the current page's memory; a reload cannot resume it.
const liveSessions = new Set<string>()
export const hasLivePractice = (course: number, id: number) => liveSessions.has(`${course}:${id}`)
export const forgetLivePractice = (course: number, id: number) => liveSessions.delete(`${course}:${id}`)
if (typeof window !== 'undefined') {
  try { for (const key of Object.keys(localStorage)) {
    if (key.startsWith('lingua.practice.draft.') || key.startsWith('lingua.practice.transcript.')) localStorage.removeItem(key)
  } } catch { /* Storage may be disabled; no new content is written here. */ }
}
export const practicePath = (course: number) => `/languages/${course}/practice`
export const practiceApi = {
  settings: () => api.get<AISettings>('/settings/ai'),
  saveSettings: (value: AISettings) => api.patch<AISettings>('/settings/ai', value),
  history: (course: number) => api.get<PracticeHistory[]>(practicePath(course)),
  historyPage: (course: number, query: PracticeHistoryQuery) => {
    const params = new URLSearchParams({page: String(query.page), page_size: String(query.pageSize), sort: query.sort})
    if (query.search.trim()) params.set('search', query.search.trim())
    query.statuses.forEach(status => params.append('status', status))
    query.modes.forEach(mode => params.append('mode', mode))
    return api.get<PracticeHistoryPage>(`${practicePath(course)}/history-page?${params}`)
  },
  delete: (course: number, id: number) => api.delete<void>(`${practicePath(course)}/${id}`),
  create: async (course: number, input: object) => {
    const session = await api.post<PracticeSession>(practicePath(course), input)
    if (session.id < 0) liveSessions.add(`${course}:${session.id}`)
    return session
  },
  get: (course: number, id: number) => api.get<PracticeSession>(`${practicePath(course)}/${id}`),
  action: (course: number, session: PracticeSession, action: string, extra: object = {}) => api.post<PracticeSession>(`${practicePath(course)}/${session.id}/actions`, {request_id: crypto.randomUUID(), revision: session.revision, action, ...extra}),
}
export const backendUrl = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8010'

/** Resume only missing preparation stages; existing text and audio are reused. */
export async function prepareListening(course: number, initial: PracticeSession, onStage: (stage: 'text' | 'audio') => void): Promise<PracticeSession> {
  let session = await practiceApi.get(course, initial.id)
  if (!session.state.material) {
    onStage('text')
    session = await practiceApi.action(course, session, 'generate')
  }
  if (!session.has_audio) {
    onStage('audio')
    const response = await fetch(`${backendUrl}${practicePath(course)}/${session.id}/audio`, {method: 'POST'})
    if (!response.ok) {
      const data = await response.json()
      throw new ApiError(response.status, 'audio', data.detail)
    }
    await response.arrayBuffer()
    session = await practiceApi.get(course, session.id)
  }
  return session
}
