import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  lessonHistoryApi,
  type FinishedLesson,
  type LessonHistoryQuery,
} from '../api/lessonHistory'
import { DayEntryPanel } from '../components/DayEntryPanel'
import { ErrorNotice } from '../components/ErrorNotice'
import { HistoryBook, HistoryFooter, type HistoryMessage } from '../components/HistoryBook'
import { LessonOutcome } from '../components/LessonOutcome'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { useHistoryParams } from '../hooks/useHistoryParams'

/** The finished lessons of the words or topics. They carry the review plan, so none can be deleted. */
export function LessonHistoryPage({ kind }: { kind: 'word' | 'topic' }) {
  const { t } = useTranslation()
  const { courseSlug } = useParams()
  const courseId = useLanguageId()
  const course = useCurrentCourse()
  const target = course?.target_language.code
  const isWord = kind === 'word'
  const heading = t(isWord ? 'lessonHistory.words' : 'lessonHistory.topics')
  const { search, debouncedSearch, sort, page, pageSize, change } = useHistoryParams(10)
  const [reading, setReading] = useState<FinishedLesson | null>(null)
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
  const message: HistoryMessage | undefined = history.isError
    ? { failed: t('path.error'), onRetry: () => void history.refetch() }
    : history.isPending
      ? 'loading'
      : total
        ? undefined
        : filtered
          ? { noMatches: t('listening.noMatches') }
          : { title: t('lessonHistory.empty'), text: t('lessonHistory.emptyHint') }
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
          <HistoryFooter
            label={heading}
            total={total}
            page={history.data?.page ?? page}
            pageSize={pageSize}
            onChange={change}
          />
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
