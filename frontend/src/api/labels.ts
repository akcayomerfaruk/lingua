import type { Label } from '../types'
import { api } from './client'

export interface LabelInput {
  name: string
  color?: string | null
}

export type LabelUpdate = Partial<LabelInput> & { order_index?: number }
export type LabelScope = 'word' | 'topic'

export const labelsApi = {
  list: (languageId: number, scope: LabelScope = 'word') => api.get<Label[]>(`/languages/${languageId}/labels?scope=${scope}`),
  create: (languageId: number, data: LabelInput, scope: LabelScope = 'word') =>
    api.post<Label>(`/languages/${languageId}/labels?scope=${scope}`, data),
  update: (languageId: number, labelId: number, data: LabelUpdate) =>
    api.patch<Label>(`/languages/${languageId}/labels/${labelId}`, data),
  remove: (languageId: number, labelId: number) =>
    api.delete<void>(`/languages/${languageId}/labels/${labelId}`),
}
