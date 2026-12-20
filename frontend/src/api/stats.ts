import { orderMeanings } from '../lib/orderMeanings'
import type { DailyActivity, DailyStat, DayEntry, Topic, Word } from '../types'
import { isJava } from './backend'
import { api } from './client'
import { javaStatsApi } from './java/stats'

interface PythonActivity {
  day: string
  learned_words?: Word[]
  reviewed_words?: Word[]
  learned_topics?: Topic[]
  reviewed_topics?: Topic[]
  practice_modes?: string[]
}

const topicEntry = (topic: Topic): DayEntry =>
  ({id: topic.id, title: topic.title, detail: topic.description, level: topic.level, topic})

const pythonStatsApi = {
  daily: (languageId: number) =>
    api.get<DailyStat[]>(`/languages/${languageId}/stats/daily`),
  /** `meaningOrder` lists the notebook's languages; the first one with a meaning describes a word. */
  activity: async (languageId: number, day: string, meaningOrder: number[]): Promise<DailyActivity> => {
    const wordEntry = (word: Word): DayEntry =>
      ({id: word.id, title: word.term, detail: orderMeanings(word, meaningOrder)[0] ?? null, level: word.level, part: word.part_of_speech, word})
    const activity = await api.get<PythonActivity>(`/languages/${languageId}/stats/activity?day=${day}`)
    return {
      day: activity.day, practice_modes: activity.practice_modes ?? [],
      learned_words: (activity.learned_words ?? []).map(wordEntry), reviewed_words: (activity.reviewed_words ?? []).map(wordEntry),
      learned_topics: (activity.learned_topics ?? []).map(topicEntry), reviewed_topics: (activity.reviewed_topics ?? []).map(topicEntry),
    }
  },
}

export type StatsApi = typeof pythonStatsApi
export const statsApi: StatsApi = isJava ? javaStatsApi : pythonStatsApi
