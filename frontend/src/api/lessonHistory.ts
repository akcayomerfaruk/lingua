import type { WordLevel } from '../types'
import { api } from './client'

export interface FinishedLesson {
  id: number
  entry_id: number
  name: string
  level: WordLevel | null
  mode: 'learn' | 'review'
  occurred_at: string
}
export interface FinishedLessonDetail extends FinishedLesson {
  recall_correct: number
  recall_attempts: number
  mistakes: number
  hints_used: number
  answers_revealed: number
  /** The answers of the writing part, in the order they were given. */
  sentences: {
    translation: string
    answer: string
    accepted: boolean
    correction: string
    explanation: string
  }[]
}
interface FinishedLessonPage {
  items: FinishedLesson[]
  total: number
  page: number
  page_size: number
}
export interface LessonHistoryQuery {
  kind: 'word' | 'topic'
  page: number
  pageSize: number
  search: string
  sort: 'newest' | 'oldest'
}

const path = (courseId: number) => `/api/notebooks/${courseId}/lessons/history`

export const lessonHistoryApi = {
  page: (courseId: number, { kind, page, pageSize, search, sort }: LessonHistoryQuery) =>
    api.get<FinishedLessonPage>(
      `${path(courseId)}?${new URLSearchParams({
        kind,
        page: String(page),
        page_size: String(pageSize),
        search,
        sort,
      })}`,
    ),
  get: (courseId: number, id: string) =>
    api.get<FinishedLessonDetail>(`${path(courseId)}/${encodeURIComponent(id)}`),
}
