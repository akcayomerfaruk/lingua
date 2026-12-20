import { api } from '../client'
import type { LabelsApi } from '../labels'
import { toLabel, type JavaLabel } from './mapping'

const path = (courseId: number) => `/api/notebooks/${courseId}/labels`

export const javaLabelsApi: LabelsApi = {
  list: async (courseId, scope = 'word') =>
    (await api.get<JavaLabel[]>(`${path(courseId)}?scope=${scope}`)).map(label => toLabel(courseId, label)),
  create: async (courseId, data, scope = 'word') =>
    toLabel(courseId, await api.post<JavaLabel>(`${path(courseId)}?scope=${scope}`, data)),
  update: async (courseId, labelId, data) =>
    toLabel(courseId, await api.put<JavaLabel>(`${path(courseId)}/${labelId}`, data)),
  reorder: async (courseId, scope, ids) => {await api.put(`${path(courseId)}/order?scope=${scope}`, {label_ids: ids})},
  remove: (courseId, labelId) => api.delete<void>(`${path(courseId)}/${labelId}`),
}
