import type { DailyActivity, DailyStat, DayEntry, DayEvent } from '../types'
import { api } from './client'

const path = (courseId: number) => `/api/notebooks/${courseId}/stats`

interface ServerDayItem {
  kind: 'word' | 'topic'
  id: number
  name: string
  detail: string | null
  part_of_speech: string | null
  level: DayEntry['level']
  studied_at: string
}
interface ServerDay {
  day: string
  learned: { entries: ServerDayItem[] }
  reviewed: { entries: ServerDayItem[] }
  practices: { mode: string; practiced_at: string }[]
}

function studies(act: 'learned' | 'reviewed', group: { entries: ServerDayItem[] }): DayEvent[] {
  return group.entries.map((item) => ({
    act,
    at: item.studied_at,
    kind: item.kind,
    entry: {
      id: item.id,
      title: item.name,
      detail: item.detail,
      level: item.level,
      part: item.part_of_speech,
    },
  }))
}

export const statsApi = {
  daily: (courseId: number) => api.get<DailyStat[]>(`${path(courseId)}/daily`),
  activity: async (courseId: number, day: string): Promise<DailyActivity> => {
    const { learned, reviewed, practices } = await api.get<ServerDay>(
      `${path(courseId)}/days/${day}`,
    )
    const events: DayEvent[] = [
      ...studies('learned', learned),
      ...studies('reviewed', reviewed),
      ...practices.map(({ mode, practiced_at }) => ({
        act: 'practiced' as const,
        at: practiced_at,
        mode,
      })),
    ]
    return { day, events: events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) }
  },
}
