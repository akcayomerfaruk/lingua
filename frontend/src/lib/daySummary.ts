import type { TFunction } from 'i18next'
import { features } from '../api/backend'
import type { DailyStat } from '../types'

/** One day's counts in words; other practice is named only where it exists. */
export function daySummary(t: TFunction, date: string, stat?: DailyStat): string {
  return t(features.practiceAreas ? 'desk.daySummary' : 'desk.daySummaryStudy', {
    date, learned: stat?.learned ?? 0, reviewed: stat?.reviewed ?? 0, practiced: stat?.practiced ?? 0,
  })
}
