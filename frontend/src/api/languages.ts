import type { Language } from '../types'
import { api } from './client'
import { languageCode, toCourse, toLanguage, type ServerLanguage, type ServerNotebook } from './mapping'

/** One of the offered languages. */
export interface LangRef {
  id: number
}

export interface CourseInput {
  color?: Language['color']
  target: LangRef
  native: LangRef
  helpers: LangRef[]
}

export interface PendingCourseDeletion {
  token: string
  expires_at: string
  course: Language
}

const path = '/api/notebooks'

interface ServerPendingDeletion { notebook: ServerNotebook; expires_at: string }

function toPending({notebook, expires_at}: ServerPendingDeletion): PendingCourseDeletion {
  // A notebook has at most one pending deletion, so its id identifies it.
  return {token: String(notebook.id), expires_at, course: toCourse(notebook)}
}

const code = (ref: LangRef) => languageCode(ref.id)

export const languagesApi = {
  list: async () => (await api.get<ServerNotebook[]>(path)).map(toCourse),
  catalog: async () => (await api.get<ServerLanguage[]>('/api/languages')).map(toLanguage),
  get: async (id: number) => toCourse(await api.get<ServerNotebook>(`${path}/${id}`)),
  create: async (data: CourseInput) => toCourse(await api.post<ServerNotebook>(path, {
    target_language: code(data.target), native_language: code(data.native),
    helper_languages: data.helpers.map(code), color: data.color,
  })),
  reorder: async (ids: number[]) => {await api.put(`${path}/order`, {notebook_ids: ids})},
  scheduleDeletion: async (id: number) => toPending(await api.post<ServerPendingDeletion>(`${path}/${id}/deletion`)),
  pendingDeletions: async () => (await api.get<ServerPendingDeletion[]>(`${path}/deletions`)).map(toPending),
  undoDeletion: async (token: string) => toCourse(await api.delete<ServerNotebook>(`${path}/${token}/deletion`)),
}
