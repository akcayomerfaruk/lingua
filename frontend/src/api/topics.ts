import type { Topic, TopicStatus, WordLevel } from '../types'
import { api } from './client'

export interface TopicInput {
  label_ids?: number[]
  title: string
  description?: string | null
  level?: WordLevel | null
  order_index?: number
  status?: TopicStatus
}

export interface TopicSuggestion {
  description: string
  level: WordLevel
  model: string
}

export interface TopicQuery {
  page: number; pageSize: number; search: string; statuses: TopicStatus[]; levels: WordLevel[]; labelIds: number[]; sort: string
}
export const topicsApi = {
  counts: (id:number) => api.get<Record<TopicStatus | 'total', number>>(`/languages/${id}/topics/counts`),
  queryPage: (id: number, query: TopicQuery) => {
    const params = new URLSearchParams({page:String(query.page), page_size:String(query.pageSize), search:query.search, sort:query.sort})
    query.statuses.forEach(value => params.append('status', value))
    query.levels.forEach(value => params.append('level', value))
    query.labelIds.forEach(value => params.append('label_id', String(value)))
    return api.get<{items:Topic[]; total:number; page:number; total_pages:number}>(`/languages/${id}/topics/page?${params}`)
  },
  page: (id: number, page: number, pageSize: number, search: string, mode: string, options: {level?: WordLevel; status?: TopicStatus; dueOn?: string}) => {
    const {level, status, dueOn} = options
    const params = new URLSearchParams({page:String(page), page_size:String(pageSize), search, mode})
    if (level) params.set('level', level)
    if (status) params.set('status', status)
    if (dueOn) params.set('due_on', dueOn)
    return api.get<{items:Topic[]; total:number; page:number; total_pages:number}>(`/languages/${id}/topics/page?${params}`)
  },
  list: (languageId: number) => api.get<Topic[]>(`/languages/${languageId}/topics`),
  create: (languageId: number, data: TopicInput) =>
    api.post<Topic & {uid: string}>(`/languages/${languageId}/topics`, data),
  update: (languageId: number, topicId: number, data: Partial<TopicInput>) =>
    api.patch<Topic>(`/languages/${languageId}/topics/${topicId}`, data),
  suggest: (languageId: number, data: { title: string; description?: string | null; level?: WordLevel | null }) =>
    api.post<TopicSuggestion>(`/languages/${languageId}/topics/suggest`, data),
  remove: (languageId: number, topicId: number, expectedUid?: string) =>
    api.delete<void>(`/languages/${languageId}/topics/${topicId}${expectedUid ? `?expected_uid=${encodeURIComponent(expectedUid)}` : ''}`),
}
