import { api, ApiError, fetchFile } from './client'
import { practicePath } from './practice'
import { toWav } from '../lib/wav'

export type SoundMaterial = {
  id: string
  focus: string
  target: string
  focus_note: string
  segments: { id: string; text: string; start: number; end: number }[]
}
export type SoundTake = {
  id: number
  client_id?: string
  created_at: string
  duration?: number
  silent?: boolean
  segment?: string
  reference_id?: string
  analysis?: {
    status: 'reviewed' | 'uncertain' | 'record_again'
    summary: string
    transcript: string
    observations: { quote: string; explanation: string; practice: string }[]
    next_step: string
    model: string
    reference: string
  }
}
const soundFetch = (path: string, options: RequestInit = {}) =>
  fetchFile(path, { ...options, signal: AbortSignal.timeout(120000) })
/** The server takes only WAV. */
async function upload(recording: Blob) {
  try {
    return await toWav(recording)
  } catch {
    throw new ApiError(400, 'sound', { code: 'invalid_audio' })
  }
}
export const soundApi = {
  audio: async (course: number, id: number, segment: string, create: boolean) =>
    (
      await soundFetch(
        `${practicePath(course)}/${id}/audio?segment=${encodeURIComponent(segment)}`,
        { method: create ? 'POST' : 'GET' },
      )
    ).blob(),
  takes: (course: number, id: number) =>
    api.get<SoundTake[]>(`${practicePath(course)}/${id}/recordings`),
  save: async (
    course: number,
    id: number,
    pending: { blob: Blob; uid: string; segment: string; referenceId: string },
  ) => {
    const body = await upload(pending.blob)
    const response = await soundFetch(
      `${practicePath(course)}/${id}/recordings?segment=${encodeURIComponent(pending.segment)}&reference_id=${pending.referenceId}`,
      { method: 'POST', headers: { 'Content-Type': body.type, 'X-Take-Id': pending.uid }, body },
    )
    return response.json() as Promise<SoundTake[]>
  },
  remove: (course: number, id: number, take: number) =>
    api.delete(`${practicePath(course)}/${id}/recordings/${take}`),
  evaluate: (course: number, id: number, take: number) =>
    api.post<SoundTake[]>(`${practicePath(course)}/${id}/recordings/${take}/evaluate`),
}
