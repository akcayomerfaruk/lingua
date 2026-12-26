import { NotebookMessage } from '../components/NotebookMessage'
import { useDeferredValue, useState } from 'react'
import { keepPreviousData, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { readingApi } from '../api/reading'
import { ApiError } from '../api/client'
import { HistoryBook, HistoryPager, type HistoryRecord } from '../components/HistoryBook'
import { StudyBackControl } from '../components/StudyBackControl'
import { useConfirm } from '../hooks/useConfirm'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { LIST_START } from '../lib/scrollHistory'
import { ReadingPage } from './ReadingPage'

export function ReadingHistoryPage({ courseId }: { courseId: number }) {
  const { courseSlug } = useParams()
  const [params] = useSearchParams()
  const id = params.get('reading')
  const base = `/languages/${courseSlug}/study/reading`
  const listParams = new URLSearchParams(params)
  listParams.delete('reading')
  const historyUrl = `${base}/history${listParams.size ? '?' + listParams : ''}`

  if (id)
    return (
      <ReadingFromHistory
        key={`${courseId}:${id}`}
        courseId={courseId}
        id={id}
        historyUrl={historyUrl}
      />
    )
  return <ReadingHistoryList courseId={courseId} base={base} />
}

const readingQuery = (courseId: number, id: string) =>
  queryOptions({
    queryKey: ['reading-archive', courseId, id],
    queryFn: ({ signal }) => readingApi.openHistory(courseId, id, signal),
    enabled: courseId > 0,
    retry: false,
  })

function ReadingFromHistory({
  courseId,
  id,
  historyUrl,
}: {
  courseId: number
  id: string
  historyUrl: string
}) {
  const { t } = useTranslation()
  const reading = useQuery(readingQuery(courseId, id))
  if (reading.data)
    return <ReadingPage courseId={courseId} archive={reading.data} historyUrl={historyUrl} />
  const error = reading.error
  const missing = error instanceof ApiError && (error.status === 404 || error.status === 422)
  return (
    <div className="reading-page">
      <StudyBackControl to={historyUrl} />
      {error ? (
        <NotebookMessage
          art="error"
          role="alert"
          text={t(missing ? 'reading.history.missing' : 'reading.history.loadError')}
        >
          {!missing && (
            <button type="button" className="btn-secondary" onClick={() => void reading.refetch()}>
              {t('insights.retry')}
            </button>
          )}
        </NotebookMessage>
      ) : (
        <p className="reading-history-empty" role="status">
          {t('common.loading')}
        </p>
      )}
    </div>
  )
}

function ReadingHistoryList({ courseId, base }: { courseId: number; base: string }) {
  const { t } = useTranslation()
  const target = useCurrentCourse()?.target_language.code
  const [params, setParams] = useSearchParams()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const notify = useOperationNotification()
  const [removing, setRemoving] = useState(false)
  const search = params.get('q')?.slice(0, 200) ?? ''
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const deferred = useDeferredValue(search)
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  const key = ['reading-history', courseId]
  const history = useQuery({
    queryKey: [...key, deferred, page, sort],
    queryFn: ({ signal }) => readingApi.history(courseId, deferred, page, sort, signal),
    enabled: courseId > 0,
    placeholderData: keepPreviousData,
  })

  async function remove(item: HistoryRecord) {
    if (removing) return
    const accepted = await confirm({
      title: t('reading.history.deleteTitle'),
      message: t('reading.history.deleteHint', { title: item.title }),
      entry: { title: item.title, detail: item.metric },
      kind: 'delete',
    })
    if (!accepted) return
    setRemoving(true)
    try {
      await readingApi.deleteHistory(courseId, item.id)
      qc.removeQueries({ queryKey: ['reading-archive', courseId, item.id] })
      await qc.invalidateQueries({ queryKey: key })
    } catch {
      notify(t('reading.history.deleteError'), 'error')
    } finally {
      setRemoving(false)
    }
  }

  function goToPage(value: number) {
    const next = new URLSearchParams(params)
    if (value === 1) next.delete('page')
    else next.set('page', String(value))
    setParams(next, { state: LIST_START })
  }

  function changeList(key: 'q' | 'sort', value: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (!value || (key === 'sort' && value === 'newest')) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const items = history.data?.items ?? []
  const visiblePage = history.data?.page ?? page
  const pages = history.data?.total_pages ?? 1
  const showSearch = Boolean(search || deferred || items.length || history.isPlaceholderData)
  const emptyHistory = history.isSuccess && !showSearch
  const message = history.isError ? (
    <NotebookMessage art="error" role="alert" inset text={t('reading.history.loadError')}>
      <button type="button" className="btn-secondary" onClick={() => void history.refetch()}>
        {t('insights.retry')}
      </button>
    </NotebookMessage>
  ) : history.isPending || history.isPlaceholderData ? (
    <p className="reading-history-empty" role="status">
      {t('common.loading')}
    </p>
  ) : emptyHistory ? (
    <NotebookMessage
      art="history"
      inset
      title={t('reading.history.empty')}
      text={t('reading.history.emptyHint')}
    />
  ) : items.length === 0 ? (
    <NotebookMessage art="search" inset title={t('reading.history.noMatches')} />
  ) : undefined
  return (
    <HistoryBook
      mode="reading"
      heading={t('reading.history.title')}
      backTo={base}
      busy={history.isFetching || search !== deferred}
      tools={
        showSearch && {
          search,
          searchLabel: t('reading.history.search'),
          maxLength: 200,
          onSearch: (value) => changeList('q', value),
          order: sort,
          onOrder: (order) => changeList('sort', order),
        }
      }
      message={message}
      records={items.map((item) => {
        const next = new URLSearchParams(params)
        next.set('reading', item.run_id)
        return {
          id: item.run_id,
          title: item.title,
          lang: target,
          timestamp: item.finished_at,
          metric: t('reading.wordCount', { count: item.word_count }),
          level: item.level,
          result:
            item.correct_count === null
              ? undefined
              : t('reading.scoreSummary', {
                  count: item.correct_count,
                  total: item.question_count,
                }),
          href: `${base}/history?${next}`,
        }
      })}
      disabled={removing}
      deleteLabel={(record) => t('reading.history.deleteNamed', { title: record.title })}
      onDelete={(record) => void remove(record)}
      preview={(record) => <ReadingPreview courseId={courseId} id={record.id} lang={target} />}
      footer={
        <HistoryPager
          label={t('reading.history.title')}
          page={visiblePage}
          pages={pages}
          onPage={goToPage}
        />
      }
    />
  )
}

function ReadingPreview({ courseId, id, lang }: { courseId: number; id: string; lang?: string }) {
  const { t } = useTranslation()
  const reading = useQuery(readingQuery(courseId, id))
  if (reading.isPending) return <p role="status">{t('common.loading')}</p>
  return (
    <p className="history-text" lang={lang} dir="auto">
      {reading.data?.passage}
    </p>
  )
}
