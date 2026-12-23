import type { TopicStatus, WordLevel } from '../types'
import { api } from './client'
import { toTopic, type ServerPage, type ServerTopic } from './mapping'

export interface TopicInput {
  label_ids?: number[]
  title: string
  description?: string | null
  level?: WordLevel | null
  order_index?: number
  status?: TopicStatus
  /** The version the edit started from. */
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
  page: number
  pageSize: number
  search: string
  statuses: TopicStatus[]
  levels: WordLevel[]
  labelIds: number[]
  sort: string
}

const path = (courseId: number) => `/api/notebooks/${courseId}/topics`

/** The server always takes the whole topic. */
function topicBody(topic: TopicInput) {
  return {
    title: topic.title,
    description: topic.description ?? null,
    level: topic.level ?? null,
    label_ids: topic.label_ids ?? [],
    version: topic.version,
  }
}

async function setStatus(courseId: number, topicId: number, status: TopicStatus) {
  return toTopic(
    courseId,
    await api.put<ServerTopic>(`${path(courseId)}/${topicId}/status`, { status }),
  )
}

export const topicsApi = {
  counts: (courseId: number) =>
    api.get<Record<TopicStatus | 'total', number>>(`${path(courseId)}/counts`),
  queryPage: async (courseId: number, query: TopicQuery) => {
    const params = new URLSearchParams({
      page: String(query.page),
      page_size: String(query.pageSize),
      search: query.search,
      sort: query.sort,
    })
    query.statuses.forEach((value) => params.append('status', value))
    query.levels.forEach((value) => params.append('level', value))
    query.labelIds.forEach((value) => params.append('label_id', String(value)))
    const result = await api.get<ServerPage<ServerTopic>>(`${path(courseId)}?${params}`)
    return { ...result, items: result.items.map((topic) => toTopic(courseId, topic)) }
  },
  list: async (courseId: number) =>
    (await api.get<ServerTopic[]>(`${path(courseId)}/export`)).map((topic) =>
      toTopic(courseId, topic),
    ),
  importRows: async (courseId: number, rows: TopicImportRow[]): Promise<TopicImportResult> => {
    const result = await api.post<{ created: number; errors: unknown[] }>(
      `${path(courseId)}/import`,
      { rows },
    )
    return { created: result.created, complete: result.errors.length === 0 }
  },
  get: async (courseId: number, topicId: number) =>
    toTopic(courseId, await api.get<ServerTopic>(`${path(courseId)}/${topicId}`)),
  create: async (courseId: number, data: TopicInput) =>
    toTopic(courseId, await api.post<ServerTopic>(path(courseId), topicBody(data))),
  update: async (courseId: number, topicId: number, { status, ...data }: Partial<TopicInput>) => {
    if (status) return setStatus(courseId, topicId, status)
    const current = toTopic(courseId, await api.get<ServerTopic>(`${path(courseId)}/${topicId}`))
    // The version the form was opened with wins, so an edit made elsewhere is not overwritten.
    const changed = {
      ...current,
      label_ids: current.labels.map((label) => label.id),
      ...data,
      version: data.version ?? current.version,
    }
    return toTopic(
      courseId,
      await api.put<ServerTopic>(`${path(courseId)}/${topicId}`, topicBody(changed)),
    )
  },
  remove: (courseId: number, topicId: number) => api.delete<void>(`${path(courseId)}/${topicId}`),
  /** The study picker: what is due, or what is still to be learned. */
  page: async (
    courseId: number,
    number: number,
    pageSize: number,
    search: string,
    mode: string,
    { level, status }: { level?: WordLevel; status?: TopicStatus },
  ) => {
    const params = new URLSearchParams({
      page: String(number),
      page_size: String(pageSize),
      search,
      sort: 'term_asc',
    })
    if (level) params.set('level', level)
    if (mode === 'review') params.set('due', 'true')
    else for (const value of status ? [status] : ['new', 'learning']) params.append('status', value)
    const result = await api.get<ServerPage<ServerTopic>>(`${path(courseId)}?${params}`)
    return { ...result, items: result.items.map((topic) => toTopic(courseId, topic)) }
  },
  suggest: (
    courseId: number,
    data: { title: string; description?: string | null; level?: WordLevel | null },
  ) => api.post<TopicSuggestion>(`${path(courseId)}/suggest`, data),
}
