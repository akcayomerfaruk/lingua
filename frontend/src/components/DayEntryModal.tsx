import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { topicsApi } from '../api/topics'
import { wordsApi } from '../api/words'
import { orderMeanings } from '../lib/orderMeanings'
import type { DayEntry, Language } from '../types'
import { LoadingState } from './LoadingBar'
import { Modal } from './Modal'
import { TopicNotebookDetail } from './NotebookDetail'
import { WordCardContent } from './WordCardContent'

/** Shows a studied word or topic in full. */
export function DayEntryModal({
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
  const meaningLangs = [course.native_language, ...course.helper_languages]
  return (
    <Modal title={entry.title} onClose={onClose}>
      {word.data ? (
        <WordCardContent
          word={word.data}
          orderedMeanings={orderMeanings(
            word.data,
            meaningLangs.map((language) => language.id),
          )}
          revealed
          langCode={course.target_language.code}
          meaningLangs={meaningLangs}
          targetLang={course.target_language}
        />
      ) : topic.data ? (
        <TopicNotebookDetail topic={topic.data} showCaption={false} />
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
    </Modal>
  )
}
