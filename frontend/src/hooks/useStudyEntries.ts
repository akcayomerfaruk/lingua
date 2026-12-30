import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { topicsApi } from '../api/topics'
import { wordsApi } from '../api/words'
import { localDayKey } from '../lib/localDayKey'
import type { ListPageSize } from '../lib/pageSizes'
import type { StudyMode } from '../lib/studyMode'
import type { DayEntry, EntryKind, WordLevel } from '../types'

export type StudyEntry = Pick<DayEntry, 'id' | 'title' | 'detail' | 'part'> & {
  level: string | null
}

/** One page of the words or topics that can be learned or are due for review. */
export function useStudyEntries({
  courseId,
  kind,
  mode,
  search,
  page,
  pageSize,
  level,
  part,
  enabled,
}: {
  courseId: number
  kind: EntryKind
  mode: StudyMode
  search: string
  page: number
  pageSize: ListPageSize
  level?: WordLevel
  part?: string
  enabled: boolean
}) {
  const [debounced, setDebounced] = useState(search)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])
  // What is due changes with the day.
  const day = mode === 'review' ? localDayKey(new Date()) : undefined
  const entries = useQuery({
    queryKey: [
      'learning-path',
      courseId,
      'picker',
      kind,
      mode,
      debounced,
      page,
      pageSize,
      level,
      part,
      day,
    ],
    queryFn: async () => {
      if (kind === 'word') {
        const result = await wordsApi.page(courseId, {
          page,
          page_size: pageSize,
          search: debounced,
          sort: 'term_asc',
          statuses: [mode === 'review' ? 'reviewing' : 'learning'],
          due_only: mode === 'review',
          level,
          part_of_speech: part,
        })
        return {
          ...result,
          items: result.items.map((word): StudyEntry => ({
            id: word.id,
            title: word.term,
            detail: word.primary_meaning,
            level: word.level,
            part: word.part_of_speech,
          })),
        }
      }
      const result = await topicsApi.page(courseId, page, pageSize, debounced, mode, { level })
      return {
        ...result,
        items: result.items.map((topic): StudyEntry => ({
          id: topic.id,
          title: topic.title,
          detail: topic.description,
          level: topic.level,
        })),
      }
    },
    enabled,
    placeholderData: keepPreviousData,
  })
  return { entries, fetching: entries.isFetching || search !== debounced }
}
