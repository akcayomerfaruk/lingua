import type { Language, LanguageBrief } from '../types'
import { isJava } from './backend'
import { api } from './client'
import { javaLanguagesApi } from './java/languages'

// Bir dile referans: mevcut katalog dili (id) ya da 'o anlik' yeni dil (code/name/native_name).
export interface LangRef {
  id?: number
  code?: string
  name?: string
  native_name?: string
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

const pythonLanguagesApi = {
  list: () => api.get<Language[]>('/languages'),
  catalog: () => api.get<LanguageBrief[]>('/languages/catalog'),
  get: (id: number) => api.get<Language>(`/languages/${id}`),
  create: (data: CourseInput) => api.post<Language>('/languages', data),
  /** Saves the order of all notebooks; every request is finished when this fails. */
  reorder: async (ids: number[]): Promise<void> => {
    const results = await Promise.allSettled(ids.map((id, order_index) => api.patch<Language>(`/languages/${id}`, {order_index})))
    const failed = results.find(result => result.status === 'rejected')
    if (failed) throw failed.reason
  },
  scheduleDeletion: (id: number) => api.post<PendingCourseDeletion>(`/languages/${id}/deletion`),
  pendingDeletions: () => api.get<PendingCourseDeletion[]>('/languages/deletions'),
  undoDeletion: (token: string) => api.post<Language>(`/languages/deletions/${token}/undo`),
}

export type LanguagesApi = typeof pythonLanguagesApi
export const languagesApi: LanguagesApi = isJava ? javaLanguagesApi : pythonLanguagesApi
