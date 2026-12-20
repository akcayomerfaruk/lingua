import { api } from '../client'
import type { CourseInput, LangRef, LanguagesApi, PendingCourseDeletion } from '../languages'
import { languageCode, toCourse, toLanguage, type JavaLanguage, type JavaNotebook } from './mapping'

const path = '/api/notebooks'

interface JavaPendingDeletion { notebook: JavaNotebook; expires_at: string }

function toPending({notebook, expires_at}: JavaPendingDeletion): PendingCourseDeletion {
  // A notebook has at most one pending deletion, so its id identifies it.
  return {token: String(notebook.id), expires_at, course: toCourse(notebook)}
}

function code(ref: LangRef): string {
  return ref.id != null ? languageCode(ref.id) : ref.code ?? ''
}

export const javaLanguagesApi: LanguagesApi = {
  list: async () => (await api.get<JavaNotebook[]>(path)).map(toCourse),
  catalog: async () => (await api.get<JavaLanguage[]>('/api/languages')).map(toLanguage),
  get: async id => toCourse(await api.get<JavaNotebook>(`${path}/${id}`)),
  create: async (data: CourseInput) => toCourse(await api.post<JavaNotebook>(path, {
    target_language: code(data.target), native_language: code(data.native),
    helper_languages: data.helpers.map(code), color: data.color,
  })),
  reorder: async ids => {await api.put(`${path}/order`, {notebook_ids: ids})},
  scheduleDeletion: async id => toPending(await api.post<JavaPendingDeletion>(`${path}/${id}/deletion`)),
  pendingDeletions: async () => (await api.get<JavaPendingDeletion[]>(`${path}/deletions`)).map(toPending),
  undoDeletion: async token => toCourse(await api.delete<JavaNotebook>(`${path}/${token}/deletion`)),
}
