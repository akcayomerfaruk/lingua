import type { DailyActivity, DailyStat, DayEntry } from '../types'
import { api } from './client'

const path = (courseId: number) => `/api/notebooks/${courseId}/stats`

interface ServerDayItem {
  kind: 'word' | 'topic'
  id: number
  name: string
  detail: string | null
  part_of_speech: string | null
  level: DayEntry['level']
}
interface ServerDay {
  day: string
  learned: { entries: ServerDayItem[] }
  reviewed: { entries: ServerDayItem[] }
  practice_modes: string[]
}

function entries(group: { entries: ServerDayItem[] }, kind: ServerDayItem['kind']): DayEntry[] {
  return group.entries
    .filter((item) => item.kind === kind)
    .map((item) => ({
      id: item.id,
      title: item.name,
      detail: item.detail,
      level: item.level,
      part: item.part_of_speech,
    }))
}

export const statsApi = {
  daily: (courseId: number) => api.get<DailyStat[]>(`${path(courseId)}/daily`),
  activity: async (courseId: number, day: string): Promise<DailyActivity> => {
    const { learned, reviewed, practice_modes } = await api.get<ServerDay>(
      `${path(courseId)}/days/${day}`,
    )
    return {
      day,
      practice_modes,
      learned_words: entries(learned, 'word'),
      learned_topics: entries(learned, 'topic'),
      reviewed_words: entries(reviewed, 'word'),
      reviewed_topics: entries(reviewed, 'topic'),
    }
  },
}
