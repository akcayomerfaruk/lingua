import { api } from './client'
import { toLabel, type ServerLabel } from './mapping'

export interface LabelInput {
  name: string
  color?: string | null
}

export type LabelScope = 'word' | 'topic'

const path = (courseId: number) => `/api/notebooks/${courseId}/labels`

export const labelsApi = {
  list: async (courseId: number, scope: LabelScope = 'word') =>
    (await api.get<ServerLabel[]>(`${path(courseId)}?scope=${scope}`)).map((label) =>
      toLabel(courseId, label),
    ),
  create: async (courseId: number, data: LabelInput, scope: LabelScope = 'word') =>
    toLabel(courseId, await api.post<ServerLabel>(`${path(courseId)}?scope=${scope}`, data)),
  update: async (courseId: number, labelId: number, data: LabelInput) =>
    toLabel(courseId, await api.put<ServerLabel>(`${path(courseId)}/${labelId}`, data)),
  reorder: async (courseId: number, scope: LabelScope, ids: number[]) => {
    await api.put(`${path(courseId)}/order?scope=${scope}`, { label_ids: ids })
  },
  remove: (courseId: number, labelId: number) => api.delete<void>(`${path(courseId)}/${labelId}`),
}
