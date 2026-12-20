import type { Label } from '../types'
import { isJava } from './backend'
import { api } from './client'
import { javaLabelsApi } from './java/labels'

export interface LabelInput {
  name: string
  color?: string | null
}

export type LabelScope = 'word' | 'topic'

const pythonLabelsApi = {
  list: (languageId: number, scope: LabelScope = 'word') => api.get<Label[]>(`/languages/${languageId}/labels?scope=${scope}`),
  create: (languageId: number, data: LabelInput, scope: LabelScope = 'word') =>
    api.post<Label>(`/languages/${languageId}/labels?scope=${scope}`, data),
  update: (languageId: number, labelId: number, data: LabelInput) =>
    api.patch<Label>(`/languages/${languageId}/labels/${labelId}`, data),
  /** `previous` is the order the server has now; only labels that moved are sent. */
  reorder: async (languageId: number, _scope: LabelScope, ids: number[], previous: number[]): Promise<void> => {
    await Promise.all(ids.map((id, order_index) => previous[order_index] === id ? undefined
      : api.patch<Label>(`/languages/${languageId}/labels/${id}`, {order_index})))
  },
  remove: (languageId: number, labelId: number) =>
    api.delete<void>(`/languages/${languageId}/labels/${labelId}`),
}

export type LabelsApi = typeof pythonLabelsApi
export const labelsApi: LabelsApi = isJava ? javaLabelsApi : pythonLabelsApi
