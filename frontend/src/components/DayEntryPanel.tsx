import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { topicsApi } from '../api/topics'
import { wordsApi } from '../api/words'
import type { DayEntry, Language } from '../types'
import { EntryDialog } from './EntryDialog'
import { LoadingState } from './LoadingBar'
import { TopicNotebookDetail, WordNotebookDetail } from './NotebookDetail'

/** Shows a studied word or topic in the same side panel as the Words and Topics pages. */
export function DayEntryPanel({
  kind,
  entry,
  course,
  onClose,
}: {
  kind: 'word' | 'topic'
  entry: DayEntry
  course: Language
  onClose: () => void
}) {
  const { t } = useTranslation()
  const options = { staleTime: Infinity, gcTime: 0 }
  const word = useQuery({
    queryKey: ['languages', course.id, 'day-entry', 'word', entry.id],
    enabled: kind === 'word',
    queryFn: () => wordsApi.get(course.id, entry.id),
    ...options,
  })
  const topic = useQuery({
    queryKey: ['languages', course.id, 'day-entry', 'topic', entry.id],
    enabled: kind === 'topic',
    queryFn: () => topicsApi.get(course.id, entry.id),
    ...options,
  })
  const { isError, refetch } = kind === 'word' ? word : topic
  return (
    <EntryDialog title={entry.title} onClose={onClose}>
      {word.data ? (
        <div className="entry-reader">
          <WordNotebookDetail
            word={word.data}
            meaningLangs={[course.native_language, ...course.helper_languages]}
            targetLang={course.target_language}
            showCaption={false}
          />
        </div>
      ) : topic.data ? (
        <div className="entry-reader">
          <TopicNotebookDetail topic={topic.data} showCaption={false} />
        </div>
      ) : isError ? (
        <div role="alert">
          <p>{t('desk.loadError')}</p>
          <button type="button" className="btn-secondary" onClick={() => void refetch()}>
            {t('insights.retry')}
          </button>
        </div>
      ) : (
        <LoadingState label={t('common.loading')} />
      )}
    </EntryDialog>
  )
}
