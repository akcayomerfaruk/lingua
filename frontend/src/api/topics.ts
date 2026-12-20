import type { Topic, TopicStatus, WordLevel } from '../types'
import { isJava } from './backend'
import { api } from './client'
import { javaTopicsApi } from './java/topics'
import { labelsApi } from './labels'

export interface TopicInput {
  label_ids?: number[]
  title: string
  description?: string | null
  level?: WordLevel | null
  order_index?: number
  status?: TopicStatus
  /** The version the edit started from; only the Java backend has one. */
  version?: number
}

export interface TopicImportRow {
  title: string
  description: string | null
  level: WordLevel | null
  labels: string[]
}

/** `complete` is false if some rows could not be saved. */
export interface TopicImportResult {
  created: number
  complete: boolean
}

export interface TopicSuggestion {
  description: string
  level: WordLevel
  model: string
}

export interface TopicQuery {
  page: number; pageSize: number; search: string; statuses: TopicStatus[]; levels: WordLevel[]; labelIds: number[]; sort: string
}
const pythonTopicsApi = {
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
  get: (languageId: number, topicId: number) => api.get<Topic>(`/languages/${languageId}/topics/${topicId}`),
  create: (languageId: number, data: TopicInput) =>
    api.post<Topic & {uid: string}>(`/languages/${languageId}/topics`, data),
  update: (languageId: number, topicId: number, data: Partial<TopicInput>) =>
    api.patch<Topic>(`/languages/${languageId}/topics/${topicId}`, data),
  importRows: async (languageId: number, rows: TopicImportRow[]): Promise<TopicImportResult> => {
    let created = 0
    try {
      const labels = await labelsApi.list(languageId, 'topic')
      const byName = new Map(labels.map(label => [label.name.trim().toLocaleLowerCase(), label.id]))
      const latest = await pythonTopicsApi.list(languageId)
      const known = new Set(latest.map(topic => topic.title.trim().toLocaleLowerCase()))
      let order = Math.max(-1, ...latest.map(topic => topic.order_index ?? -1)) + 1
      for (const row of rows) {
        if (known.has(row.title.toLocaleLowerCase())) continue
        const labelIds: number[] = []
        for (const name of row.labels) {
          const key = name.trim().toLocaleLowerCase()
          let id = byName.get(key)
          if (id === undefined) { id = (await labelsApi.create(languageId, { name: name.trim() }, 'topic')).id; byName.set(key, id) }
          labelIds.push(id)
        }
        await pythonTopicsApi.create(languageId, { title: row.title, description: row.description, level: row.level, label_ids: labelIds, status: 'new', order_index: order++ })
        known.add(row.title.toLocaleLowerCase()); created++
      }
      return { created, complete: true }
    } catch { return { created, complete: false } }
  },
  suggest: (languageId: number, data: { title: string; description?: string | null; level?: WordLevel | null }) =>
    api.post<TopicSuggestion>(`/languages/${languageId}/topics/suggest`, data),
  remove: (languageId: number, topicId: number, expectedUid?: string) =>
    api.delete<void>(`/languages/${languageId}/topics/${topicId}${expectedUid ? `?expected_uid=${encodeURIComponent(expectedUid)}` : ''}`),
}

export type TopicsApi = typeof pythonTopicsApi
export const topicsApi: TopicsApi = isJava ? javaTopicsApi : pythonTopicsApi
