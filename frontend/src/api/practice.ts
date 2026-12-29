import { api, fetchFile } from './client'
import { csrfToken } from './session'
import type { ReadingCandidate, ReadingSelection } from './reading'
import type { LiveToken } from '../lib/liveConversation'

export const modes = [
  'reading',
  'listening',
  'speaking',
  'chat',
  'writing',
  'shadowing',
  'pronunciation',
] as const
export type PracticeMode = (typeof modes)[number]
const archiveModes = ['writing', 'chat', 'speaking', 'shadowing', 'pronunciation'] as const
export type ArchivedPracticeMode = (typeof archiveModes)[number]
export const isArchivableMode = (mode: unknown): mode is ArchivedPracticeMode =>
  archiveModes.some((value) => value === mode)
export interface Chain {
  models: string[]
  auto_fallback: boolean
}
export interface AISettings {
  text: Chain
  live: Chain
  speech: Chain
  key_configured: boolean
  catalog?: Record<'text' | 'live' | 'speech', string[]>
}
export interface Feedback {
  editorially_reviewed?: boolean
  summary: string
  strengths: string[]
  improvements: string[]
  revision: string
  revision_needs_review?: boolean
  revision_withheld?: boolean
  task_status?: 'complete' | 'incomplete' | 'uncertain'
  corrections?: {
    quote: string
    suggestion: string
    explanation: string
    kind: 'error' | 'style'
  }[]
  requirements?: {
    /** Missing for the length, which has a measurement instead. */
    requirement?: string
    status: 'met' | 'missing' | 'uncertain'
    evidence: string
    explanation: string
    verification_uncertain?: boolean
    measurement?: { count: number; min: number; max: number }
  }[]
}
export interface ChatFeedback extends Feedback {
  title: string
  evidence: {
    message_id: string
    quote: string
    explanation: string
    suggestion: string
    kind: 'error' | 'style' | 'strength'
  }[]
  next_step: string
  transcript_snapshot: string
  message_count: number
  limited_sample: boolean
}
export interface ChatMessage {
  id?: string
  client_id?: string
  role: string
  text: string
  created_at?: string
  model?: string
  correction?: string
  notes?: { kind: string; quote: string; explanation: string; suggestion: string }[]
  sequence?: number
  message_revision?: number
  transcript_status?: 'final' | 'partial'
  interrupted?: boolean
  edited?: boolean
  original_text?: string
  local_status?: 'pending' | 'failed' | 'live'
}
export interface PracticeSession {
  id: number
  mode: PracticeMode
  status: string
  revision: number
  has_audio: boolean
  archive_id?: number
  created_at: string
  updated_at: string
  state: {
    saved_to_history?: boolean
    history_title?: string
    assignment?: {
      title: string
      prompt: string
      requirements?: string[]
      audience?: string
      purpose?: string
      guiding_questions?: string[]
      min_words?: number
      max_words?: number
      /** The one of the requirements about the length, in older tasks. */
      length_requirement?: string
    }
    sound?: import('./sound').SoundMaterial
    sound_ready?: string[]
    sound_focus?: string
    evaluation_count?: number
    level: string
    topic: string
    words: string[]
    topics: string[]
    draft: string
    input_material: string
    active_model: string | null
    audio_model?: string
    live_model?: string
    speaking_duration_ms?: number
    hint?: string
    feedback?: Feedback
    feedback_stale?: boolean
    messages: ChatMessage[]
    versions: { text: string; feedback: Feedback }[]
    material?: {
      title: string
      passage: string
      focus_note?: string
      questions: {
        question: string
        options: string[]
        answer?: number
        explanation?: string
        evidence?: string
        option_feedback?: string[]
      }[]
    }
    results?: { selected: number; correct: boolean }[]
    listening_checks?: Record<string, { selected: number; correct: boolean }>
    listening_options?: { duration_seconds: number; theme: string; format: string }
    listening_duration_check?: { target: number; actual: number } | null
    listening_questions_pending?: boolean
    selections?: (number | null)[]
    audio_position?: number
    audio_speed?: number
  }
}
export interface PracticeHistory {
  id: number
  mode: PracticeMode
  topic: string
  status: string
  updated_at: string
  archived?: boolean
  title?: string
  level?: string
  has_audio?: boolean
  excerpt?: string
  correct?: number | null
  question_count?: number
  word_count?: number
  message_count?: number
  audio_duration_seconds?: number | null
  speaking_duration_ms?: number | null
  created_at?: string
}
export interface PracticeHistoryPage {
  items: PracticeHistory[]
  total: number
  page: number
  page_size: number
}
export interface PracticeHistoryQuery {
  page: number
  pageSize: number
  search: string
  statuses: string[]
  modes: PracticeMode[]
  sort: 'newest' | 'oldest'
}
// The temporary sound practices exist only while their page is open; a reload cannot resume them.
const liveSessions = new Set<string>()
export const hasLivePractice = (course: number, id: number) => liveSessions.has(`${course}:${id}`)
export const forgetLivePractice = (course: number, id: number) =>
  liveSessions.delete(`${course}:${id}`)
if (typeof window !== 'undefined') {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('lingua.practice.draft.') || key.startsWith('lingua.practice.transcript.'))
        localStorage.removeItem(key)
    }
  } catch {
    /* Storage may be disabled; no new content is written here. */
  }
}
/** The server keeps listenings apart from the other areas. */
export const practicePath = (course: number, mode?: string) =>
  `/api/notebooks/${course}/${mode === 'listening' ? 'listening' : 'practice'}`
/** For the same reason a listening and another session may have the same number. */
export const practiceKey = (course: number, id: number | string | undefined, mode?: string) => [
  mode === 'listening' ? 'listening' : 'practice',
  course,
  String(id),
]
/** Signs of life and leaving: sent outside the api client, because a closing page cannot wait for the answer. */
async function signal(
  course: number,
  id: number,
  name: 'heartbeat' | 'discard',
  options: RequestInit,
) {
  return fetch(`${practicePath(course)}/${id}/${name}`, {
    method: 'POST',
    headers: { 'X-XSRF-TOKEN': await csrfToken() },
    ...options,
  })
}
export const sendHeartbeat = (course: number, id: number) =>
  signal(course, id, 'heartbeat', { cache: 'no-store' })
export const sendDiscard = (course: number, id: number) =>
  signal(course, id, 'discard', { keepalive: true }).then(
    () => {},
    () => {},
  )
/** A start response can arrive after its page was left. Practices that save themselves need nothing. */
export function discardUnopenedPractice(course: number, id: number) {
  if (id >= 0) return
  forgetLivePractice(course, id)
  void sendDiscard(course, id)
}
export const practiceApi = {
  historyPage: (course: number, query: PracticeHistoryQuery, signal?: AbortSignal) => {
    const params = new URLSearchParams({
      page: String(query.page),
      page_size: String(query.pageSize),
      sort: query.sort,
    })
    if (query.search.trim()) params.set('search', query.search.trim())
    query.statuses.forEach((status) => params.append('status', status))
    query.modes.forEach((mode) => params.append('mode', mode))
    return api.get<PracticeHistoryPage>(
      `${practicePath(course, query.modes[0])}/history-page?${params}`,
      signal,
    )
  },
  delete: (course: number, id: number, mode?: string) =>
    api.delete<void>(`${practicePath(course, mode)}/${id}`),
  create: async (course: number, input: { mode: string; [field: string]: unknown }) => {
    const session = await api.post<PracticeSession>(practicePath(course, input.mode), input)
    if (session.id < 0) liveSessions.add(`${course}:${session.id}`)
    return session
  },
  get: (course: number, id: number, mode?: string) =>
    api.get<PracticeSession>(`${practicePath(course, mode)}/${id}`),
  explainChat: (
    course: number,
    id: number,
    message_id: string,
    selection: ReadingSelection & { message_revision?: number },
  ) =>
    api.post<ReadingCandidate>(`${practicePath(course)}/${id}/explain`, {
      message_id,
      ...selection,
    }),
  /** Lets the browser connect to the provider once. The server picks the chosen model itself. */
  liveToken: (course: number, id: number) =>
    api.post<LiveToken>(`${practicePath(course)}/${id}/live-token`),
  action: (course: number, session: PracticeSession, action: string, extra: object = {}) =>
    api.post<PracticeSession>(`${practicePath(course, session.mode)}/${session.id}/actions`, {
      request_id: crypto.randomUUID(),
      revision: session.revision,
      action,
      ...extra,
    }),
}

let preparedAudio: { course: number; id: number; blob: Blob } | undefined
export function getPreparedListeningAudio(course: number, id: number) {
  if (preparedAudio?.course !== course || preparedAudio.id !== id) return
  return preparedAudio.blob
}

/** Resume only missing preparation stages; existing text and audio are reused. */
export type ListeningStage = 'text' | 'passage' | 'audio' | 'questions'
export async function prepareListening(
  course: number,
  initial: PracticeSession,
  onStage: (stage: ListeningStage) => void,
  {
    isCurrent = () => true,
    acceptDuration = false,
  }: { isCurrent?: () => boolean; acceptDuration?: boolean } = {},
): Promise<PracticeSession> {
  let session = await practiceApi.get(course, initial.id, 'listening')
  if (!isCurrent()) throw new DOMException('Listening preparation was cancelled', 'AbortError')
  if (!session.state.material) {
    onStage((session.state.listening_options?.duration_seconds ?? 0) >= 120 ? 'passage' : 'text')
    session = await practiceApi.action(course, session, 'generate')
  }
  if (!session.has_audio) {
    if (!isCurrent()) throw new DOMException('Listening preparation was cancelled', 'AbortError')
    onStage('audio')
    const response = await fetchFile(`${practicePath(course, 'listening')}/${session.id}/audio`, {
      method: 'POST',
    })
    preparedAudio = { course, id: session.id, blob: await response.blob() }
    session = await practiceApi.get(course, session.id, 'listening')
  }
  if (!session.state.material || !session.has_audio)
    throw new Error('Listening preparation was not saved')
  if (session.state.listening_questions_pending) {
    if (!isCurrent()) throw new DOMException('Listening preparation was cancelled', 'AbortError')
    if (session.state.listening_duration_check && !acceptDuration) return session
    onStage('questions')
    session = await practiceApi.action(course, session, 'listening_questions')
  }
  return session
}
