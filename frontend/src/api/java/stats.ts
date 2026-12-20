import type { DailyActivity, DailyStat, DayEntry } from '../../types'
import { api } from '../client'
import type { StatsApi } from '../stats'

const path = (courseId: number) => `/api/notebooks/${courseId}/stats`

interface JavaDayItem {
  kind: 'word' | 'topic'; id: number; name: string; detail: string | null; part_of_speech: string | null
  level: DayEntry['level']
}
interface JavaDay { day: string; learned: {entries: JavaDayItem[]}; reviewed: {entries: JavaDayItem[]} }

function entries(group: {entries: JavaDayItem[]}, kind: JavaDayItem['kind']): DayEntry[] {
  return group.entries.filter(item => item.kind === kind)
    .map(item => ({id: item.id, title: item.name, detail: item.detail, level: item.level, part: item.part_of_speech}))
}

export const javaStatsApi: StatsApi = {
  daily: async courseId =>
    (await api.get<Omit<DailyStat, 'practiced'>[]>(`${path(courseId)}/daily`)).map(day => ({...day, practiced: 0})),
  activity: async (courseId, day): Promise<DailyActivity> => {
    const {learned, reviewed} = await api.get<JavaDay>(`${path(courseId)}/days/${day}`)
    return {
      day, practice_modes: [],
      learned_words: entries(learned, 'word'), learned_topics: entries(learned, 'topic'),
      reviewed_words: entries(reviewed, 'word'), reviewed_topics: entries(reviewed, 'topic'),
    }
  },
}
