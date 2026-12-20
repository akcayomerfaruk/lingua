import { useQuery } from '@tanstack/react-query'

import { useCurrentCourse } from './useCurrentCourse'
import { statsApi } from '../api/stats'

export function useDailyStats(languageId: number) {
  return useQuery({
    queryKey: ['languages', languageId, 'stats', 'daily'],
    queryFn: () => statsApi.daily(languageId),
    enabled: languageId > 0,
  })
}

export function useDailyActivity(languageId: number, day: string) {
  const course = useCurrentCourse()
  const meaningOrder = course ? [course.native_language.id, ...course.helper_languages.map(language => language.id)] : []
  return useQuery({
    queryKey: ['languages', languageId, 'stats', 'activity', day],
    queryFn: () => statsApi.activity(languageId, day, meaningOrder),
    // The notebook's languages decide which meaning describes a word.
    enabled: languageId > 0 && Boolean(day) && Boolean(course),
  })
}
