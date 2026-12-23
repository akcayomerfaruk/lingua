import type { TFunction } from 'i18next'
import type { DailyStat } from '../types'

/** One day's counts in words. */
export function daySummary(t: TFunction, date: string, stat?: DailyStat): string {
  return t('desk.daySummary', {
    date,
    learned: stat?.learned ?? 0,
    reviewed: stat?.reviewed ?? 0,
    practiced: stat?.practiced ?? 0,
  })
}
