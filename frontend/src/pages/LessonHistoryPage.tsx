import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  lessonHistoryApi,
  type FinishedLesson,
  type LessonHistoryQuery,
} from '../api/lessonHistory'
import { DayEntryPanel } from '../components/DayEntryPanel'
import { ErrorNotice } from '../components/ErrorNotice'
import { HistoryBook, HistoryPager } from '../components/HistoryBook'
import { LessonOutcome } from '../components/LessonOutcome'
import { NotebookMessage } from '../components/NotebookMessage'
import { PageSizeSelect } from '../components/PageSizeSelect'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { LIST_START } from '../lib/scrollHistory'

/** The finished lessons of the words or topics. They carry the review plan, so none can be deleted. */
export function LessonHistoryPage({ kind }: { kind: 'word' | 'topic' }) {
  const { t } = useTranslation()
  const { courseSlug } = useParams()
  const courseId = useLanguageId()
  const course = useCurrentCourse()
  const target = course?.target_language.code
  const isWord = kind === 'word'
  const heading = t(isWord ? 'lessonHistory.words' : 'lessonHistory.topics')
  const [params, setParams] = useSearchParams()
  const search = params.get('q')?.slice(0, 100) ?? ''
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  const requestedSize = Number(params.get('size'))
  const pageSize = [5, 10, 25].includes(requestedSize) ? requestedSize : 10
  const [debouncedSearch, setDebouncedSearch] = useState(search)
  const [reading, setReading] = useState<FinishedLesson | null>(null)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])
  function change(values: Record<string, string | number>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value === '' || (key === 'page' && value === 1) || (key === 'sort' && value === 'newest'))
        next.delete(key)
      else next.set(key, String(value))
    }
    const turning = Object.keys(values).join() === 'page'
    setParams(next, { replace: true, state: turning ? LIST_START : undefined })
  }
  const query: LessonHistoryQuery = { kind, page, pageSize, search: debouncedSearch, sort }
  const history = useQuery({
    queryKey: ['learning-path', courseId, 'history', query],
    queryFn: () => lessonHistoryApi.page(courseId, query),
    enabled: courseId > 0,
    placeholderData: keepPreviousData,
  })
  const items = history.data?.items ?? []
  const total = history.data?.total ?? 0
  const filtered = Boolean(search.trim())
  const message = history.isError ? (
    <NotebookMessage art="error" role="alert" inset text={t('path.error')}>
      <button className="btn-secondary" onClick={() => void history.refetch()}>
        {t('insights.retry')}
      </button>
    </NotebookMessage>
  ) : history.isPending ? (
    <p role="status">{t('common.loading')}</p>
  ) : !total ? (
    filtered ? (
      <NotebookMessage art="search" inset title={t('listening.noMatches')} />
    ) : (
      <NotebookMessage
        art="history"
        inset
        title={t('lessonHistory.empty')}
        text={t('lessonHistory.emptyHint')}
      />
    )
  ) : undefined
  return (
    <>
      <HistoryBook
        mode={isWord ? 'vocabulary' : 'topics'}
        heading={heading}
        backTo={`/languages/${courseSlug}/study/${isWord ? 'vocabulary' : 'topics'}`}
        busy={history.isFetching}
        tools={
          Boolean(filtered || total || history.isPlaceholderData || history.isError) && {
            search,
            searchLabel: t(isWord ? 'lessonHistory.searchWords' : 'lessonHistory.searchTopics'),
            maxLength: 100,
            onSearch: (value) => change({ q: value, page: 1 }),
            order: sort,
            onOrder: (value) => change({ sort: value, page: 1 }),
          }
        }
        message={message}
        records={items.map((lesson) => ({
          id: String(lesson.id),
          title: lesson.name,
          lang: target,
          timestamp: lesson.occurred_at,
          showTime: true,
          metric: t(lesson.mode === 'review' ? 'lessonHistory.reviewed' : 'learning.learned'),
          level: lesson.level,
        }))}
        disabled={history.isPlaceholderData || search !== debouncedSearch}
        openLabel={t(isWord ? 'lessonHistory.openWord' : 'lessonHistory.openTopic')}
        onOpen={(record) =>
          setReading(items.find((lesson) => String(lesson.id) === record.id) ?? null)
        }
        preview={(record) => <LessonPreview courseId={courseId} id={record.id} lang={target} />}
        footer={
          <footer className="history-footer">
            <span>{t('listening.count', { count: total })}</span>
            <div>
              <PageSizeSelect
                value={pageSize}
                sizes={[5, 10, 25]}
                label={t('words.perPage')}
                onChange={(value) => change({ size: value, page: 1 })}
              />
              <HistoryPager
                label={heading}
                page={history.data?.page ?? page}
                pages={Math.max(1, Math.ceil(total / pageSize))}
                onPage={(value) => change({ page: value })}
              />
            </div>
          </footer>
        }
      />
      {reading && course && (
        <DayEntryPanel
          kind={kind}
          entry={{
            id: reading.entry_id,
            title: reading.name,
            detail: null,
            level: reading.level,
          }}
          course={course}
          onClose={() => setReading(null)}
        />
      )}
    </>
  )
}

function LessonPreview({ courseId, id, lang }: { courseId: number; id: string; lang?: string }) {
  const { t } = useTranslation()
  const lesson = useQuery({
    queryKey: ['learning-path', courseId, 'history', 'lesson', id],
    queryFn: () => lessonHistoryApi.get(courseId, id),
    // A finished lesson never changes.
    staleTime: Infinity,
  })
  if (lesson.isPending) return <p role="status">{t('common.loading')}</p>
  if (lesson.isError)
    return <ErrorNotice onRetry={() => void lesson.refetch()}>{t('desk.loadError')}</ErrorNotice>
  const { data } = lesson
  return (
    <div className="lesson-record">
      <LessonOutcome
        attempts={data.recall_attempts}
        atOnce={data.recall_correct}
        mistakes={data.mistakes}
        hints={data.hints_used}
        revealed={data.answers_revealed}
      />
      {data.sentences.length > 0 && (
        <section>
          <h3 className="book-kicker">{t('lessonHistory.sentences')}</h3>
          <ol className="lesson-written">
            {data.sentences.map((sentence, index) => (
              <li key={index} className={sentence.accepted ? undefined : 'is-wrong'}>
                <small dir="auto">{sentence.translation}</small>
                <p lang={lang} dir="auto">
                  <span className="sr-only">
                    {t(sentence.accepted ? 'reading.verdictCorrect' : 'reading.verdictWrong')}:{' '}
                  </span>
                  {sentence.answer}
                </p>
                {sentence.correction && (
                  <p className="lesson-written-correction">
                    <span className="sr-only">{t('lessonNotebook.naturalAnswer')}: </span>
                    <span lang={lang} dir="auto">
                      {sentence.correction}
                    </span>
                  </p>
                )}
                {sentence.correction && sentence.explanation && (
                  <small>{sentence.explanation}</small>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
