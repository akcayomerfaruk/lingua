import type { Topic, WordLevel } from '../types'
import { parseCsv, toCsv } from './csv'
import { LEVELS } from './entryOptions'

export interface TopicCsvRow {
  title: string
  description: string | null
  level: WordLevel | null
  labels: string[]
}
export function topicsToCsv(topics: Topic[]): string {
  return toCsv([
    ['title', 'description', 'level', 'labels'],
    ...topics.map((topic) => [
      topic.title,
      topic.description ?? '',
      topic.level ?? '',
      JSON.stringify(topic.labels.map((label) => label.name)),
    ]),
  ])
}
export function parseTopicsCsv(text: string): TopicCsvRow[] {
  const [header, ...rows] = parseCsv(text)
  if (!header || header.slice(0, 4).join(',').toLowerCase() !== 'title,description,level,labels')
    throw new Error('invalid_csv')
  return rows
    .filter((row) => row.some((cell) => cell.trim()))
    .map((cells) => {
      const [title, description = '', rawLevel = '', rawLabels = ''] = cells
      const level = rawLevel.trim().toUpperCase()
      const labels: unknown = rawLabels.trim() ? JSON.parse(rawLabels) : []
      if (
        !title?.trim() ||
        cells.length > 4 ||
        (level && !(LEVELS as readonly string[]).includes(level)) ||
        !Array.isArray(labels) ||
        labels.some((label) => typeof label !== 'string' || !label.trim())
      )
        throw new Error('invalid_csv')
      return {
        title: title.trim(),
        description: description || null,
        level: (level || null) as WordLevel | null,
        labels: [...new Set(labels as string[])],
      }
    })
}
