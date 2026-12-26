import { NotebookMessage } from './NotebookMessage'
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  practiceApi,
  practiceKey,
  type ArchivedPracticeMode,
  type PracticeHistory,
  type PracticeHistoryQuery,
} from '../api/practice'
import { HistoryBook, HistoryPager } from './HistoryBook'
import { PageSizeSelect } from './PageSizeSelect'
import { ConfirmationDialog } from './ConfirmationDialog'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { formatPlaybackTime } from '../lib/playback'
import { LIST_START } from '../lib/scrollHistory'
import { ErrorNotice } from './ErrorNotice'

function historyTimestamp(row: PracticeHistory) {
  const date = row.created_at || row.updated_at
  return /(?:Z|[+-]\d\d:\d\d)$/.test(date) ? date : `${date}Z`
}

function formatSpokenDuration(milliseconds: number, locale?: string) {
  const total = milliseconds > 0 ? Math.max(1, Math.round(milliseconds / 1000)) : 0
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  const parts = []
  if (minutes)
    parts.push(new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute' }).format(minutes))
  if (seconds || !minutes)
    parts.push(new Intl.NumberFormat(locale, { style: 'unit', unit: 'second' }).format(seconds))
  return parts.join(' ')
}

export function PracticeHistoryPage({
  courseId,
  mode,
}: {
  courseId: number
  mode: 'listening' | ArchivedPracticeMode
}) {
  const { t, i18n } = useTranslation()
  const { courseSlug } = useParams()
  const listening = mode === 'listening'
  const modeName = t(`studio.modes.${mode}`)
  const heading = t(listening ? 'listening.history' : 'practiceArchive.title', { mode: modeName })
  const titleFallback = listening ? modeName : t('studio.blankPage')
  const searchLabel = t(listening ? 'reading.history.search' : 'listening.search')
  const base = `/languages/${courseSlug}/study/${mode}`
  const target = useCurrentCourse()?.target_language.code
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const search = params.get('q')?.slice(0, 100) ?? ''
  const requestedStatus = params.get('status')
  const status =
    !listening && (requestedStatus === 'active' || requestedStatus === 'completed')
      ? requestedStatus
      : null
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  const requestedSize = Number(params.get('size'))
  const pageSize = listening ? 8 : [5, 10, 25].includes(requestedSize) ? requestedSize : 5
  const [debouncedSearch, setDebouncedSearch] = useState(search)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])
  function historyParams() {
    const next = new URLSearchParams(params)
    if (listening) ['status', 'size'].forEach((key) => next.delete(key))
    return next
  }
  function change(values: Record<string, string | number>) {
    const next = historyParams()
    for (const [key, value] of Object.entries(values)) {
      if (value === '' || (key === 'page' && value === 1) || (key === 'sort' && value === 'newest'))
        next.delete(key)
      else next.set(key, String(value))
    }
    const turning = Object.keys(values).join() === 'page'
    setParams(next, { replace: true, state: turning ? LIST_START : undefined })
  }
  const [removing, setRemoving] = useState<PracticeHistory | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const query: PracticeHistoryQuery = {
    page,
    pageSize,
    search: debouncedSearch,
    statuses: status ? [status] : [],
    modes: [mode],
    sort,
  }
  const history = useQuery({
    queryKey: ['practice-history', courseId, query],
    queryFn: ({ signal }) => practiceApi.historyPage(courseId, query, signal),
    enabled: courseId > 0,
    placeholderData: keepPreviousData,
  })
  const total = history.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const filtered = Boolean(search.trim() || status)
  const showTools = Boolean(
    search || filtered || total || history.isPlaceholderData || history.isError,
  )
  async function remove() {
    if (!removing) return
    setBusy(true)
    setError('')
    try {
      await practiceApi.delete(courseId, removing.id, mode)
      qc.removeQueries({ queryKey: practiceKey(courseId, removing.id, mode) })
      setRemoving(null)
      if (history.data?.items.length === 1 && page > 1) change({ page: page - 1 })
      await qc.invalidateQueries({ queryKey: ['practice-history', courseId] })
    } catch {
      setError(t('studio.error'))
    } finally {
      setBusy(false)
    }
  }
  const currentPage = history.data?.page ?? page
  const stale = history.isPlaceholderData || search !== debouncedSearch
  const message = history.isError ? (
    <NotebookMessage art="error" role="alert" inset text={t('studio.error')}>
      <button className="btn-secondary" onClick={() => void history.refetch()}>
        {t('insights.retry')}
      </button>
    </NotebookMessage>
  ) : history.isPending ? (
    <p role="status">{t('common.loading')}</p>
  ) : !total && !filtered ? (
    <NotebookMessage
      art="history"
      inset
      title={t(listening ? 'listening.empty' : 'practiceArchive.empty')}
      text={t(listening ? 'listening.emptyHint' : 'practiceArchive.emptyHint')}
    />
  ) : !total ? (
    <NotebookMessage art="search" inset title={t('listening.noMatches')} />
  ) : undefined
  function metric(row: PracticeHistory) {
    if (listening)
      return row.audio_duration_seconds == null
        ? undefined
        : formatPlaybackTime(row.audio_duration_seconds)
    if (row.word_count != null) return t('reading.wordCount', { count: row.word_count })
    if (row.message_count != null)
      return t('practiceArchive.messageCount', { count: row.message_count })
    if (row.speaking_duration_ms != null)
      return t('practiceArchive.spokenFor', {
        duration: formatSpokenDuration(row.speaking_duration_ms, i18n.resolvedLanguage),
      })
    return undefined
  }
  const pager = (
    <HistoryPager
      label={heading}
      page={currentPage}
      pages={pages}
      onPage={(value) => change({ page: value })}
    />
  )
  return (
    <>
      <HistoryBook
        mode={mode}
        heading={heading}
        backTo={base}
        busy={history.isFetching}
        tools={
          showTools && {
            search,
            searchLabel,
            maxLength: 100,
            onSearch: (value) => change({ q: value, page: 1 }),
            order: sort,
            onOrder: (value) => change({ sort: value, page: 1 }),
          }
        }
        message={message}
        records={(history.data?.items ?? []).map((row) => {
          const next = historyParams()
          return {
            id: String(row.id),
            title: row.title || titleFallback,
            lang: row.title ? target : undefined,
            timestamp: historyTimestamp(row),
            metric: metric(row),
            level: row.level,
            href: `${base}/${row.id}${next.size ? '?' + next : ''}`,
          }
        })}
        disabled={stale}
        deleteLabel={(record) => t('listening.deleteNamed', { title: record.title })}
        onDelete={(record) => {
          setError('')
          setRemoving(history.data?.items.find((row) => String(row.id) === record.id) ?? null)
        }}
        preview={(record) => (
          <PracticePreview courseId={courseId} id={record.id} mode={mode} lang={target} />
        )}
        footer={
          listening ? (
            pager
          ) : (
            <footer className="history-footer">
              <span>{t('listening.count', { count: total })}</span>
              <div>
                <PageSizeSelect
                  value={pageSize}
                  sizes={[5, 10, 25]}
                  label={t('words.perPage')}
                  onChange={(value) => change({ size: value, page: 1 })}
                />
                {pager}
              </div>
            </footer>
          )
        }
      />
      {removing && (
        <ConfirmationDialog
          title={t('listening.delete')}
          kind="delete"
          entry={{ title: removing.title || titleFallback, detail: metric(removing) }}
          busy={busy}
          onCancel={() => setRemoving(null)}
          onConfirm={() => void remove()}
        >
          <p>
            {t(listening ? 'listening.deleteConfirm' : 'practiceArchive.deleteConfirm', {
              title: removing.title || titleFallback,
            })}
          </p>
          {error && <ErrorNotice>{error}</ErrorNotice>}
        </ConfirmationDialog>
      )}
    </>
  )
}

/** The beginning of a record. A listening keeps its text until it is opened. */
function PracticePreview({
  courseId,
  id,
  mode,
  lang,
}: {
  courseId: number
  id: string
  mode: 'listening' | ArchivedPracticeMode
  lang?: string
}) {
  const { t } = useTranslation()
  const session = useQuery({
    queryKey: practiceKey(courseId, id, mode),
    queryFn: () => practiceApi.get(courseId, Number(id), mode),
  })
  if (session.isPending) return <p role="status">{t('common.loading')}</p>
  if (!session.data) return null
  const { state } = session.data
  if (mode === 'listening') {
    const results = (state.results ?? []).filter(Boolean)
    return (
      <p>
        {results.length
          ? t('reading.scoreSummary', {
              count: results.filter((result) => result.correct).length,
              total: state.material?.questions.length ?? results.length,
            })
          : t('listening.transcriptLater')}
      </p>
    )
  }
  if (mode === 'chat' || mode === 'speaking')
    return (
      <div className="history-messages" lang={lang}>
        {state.messages.slice(0, 4).map((message, index) => (
          <p
            key={message.id ?? index}
            className={message.role === 'user' ? 'is-user' : undefined}
            dir="auto"
          >
            {message.text}
          </p>
        ))}
      </div>
    )
  return (
    <p className="history-text" lang={lang} dir="auto">
      {mode === 'writing' ? state.draft : state.material?.passage || state.input_material}
    </p>
  )
}
