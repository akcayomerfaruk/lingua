import { NotebookMessage } from './NotebookMessage'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  practiceApi,
  practiceKey,
  type ArchivedPracticeMode,
  type PracticeHistory,
  type PracticeHistoryQuery,
} from '../api/practice'
import SearchField from './SearchField'
import { PageSizeSelect } from './PageSizeSelect'
import { ConfirmationDialog } from './ConfirmationDialog'
import { NavigationIcon } from './NavigationIcon'
import { StudyBackControl } from './StudyBackControl'
import { StudyPageHeading } from './StudyPageHeading'
import { StudyHistoryDays, StudyHistorySort } from './StudyHistoryDays'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { formatPlaybackTime } from '../lib/playback'
import { LIST_START } from '../lib/scrollHistory'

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
  const pagination = (pages > 1 || (!listening && page > 1)) && (
    <nav aria-label={heading} className={listening ? 'reading-history-pagination' : undefined}>
      <button
        type="button"
        className="btn-icon pager-arrow"
        disabled={currentPage <= 1}
        onClick={() => change({ page: currentPage - 1 })}
        aria-label={t('words.previousPage')}
      >
        <NavigationIcon name="previous" />
      </button>
      <span>
        {currentPage} / {pages}
      </span>
      <button
        type="button"
        className="btn-icon pager-arrow"
        disabled={currentPage >= pages}
        onClick={() => change({ page: currentPage + 1 })}
        aria-label={t('words.nextPage')}
      >
        <NavigationIcon name="next" />
      </button>
    </nav>
  )
  return (
    <div className="reading-page reading-history-page" data-study-mode={mode}>
      <StudyBackControl to={base} />
      <StudyPageHeading title={heading} icon="journal" />
      <section
        className="reading-history-paper"
        data-list-start
        tabIndex={-1}
        aria-label={heading}
        aria-busy={history.isFetching}
      >
        {showTools && (
          <div className="study-search-row study-history-search-row">
            <SearchField
              value={search}
              maxLength={100}
              onChange={(e) => change({ q: e.target.value, page: 1 })}
              placeholder={searchLabel}
              aria-label={searchLabel}
            />
            <StudyHistorySort value={sort} onChange={(value) => change({ sort: value, page: 1 })} />
          </div>
        )}
        {history.isError ? (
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
        ) : (
          <>
            <StudyHistoryDays
              items={history.data.items}
              locale={i18n.resolvedLanguage}
              timestamp={historyTimestamp}
              renderEntry={(row) => {
                const title = row.title || titleFallback
                const titleId = `practice-history-title-${row.id}`
                const next = historyParams()
                let metric: string | undefined
                if (listening && row.audio_duration_seconds != null)
                  metric = formatPlaybackTime(row.audio_duration_seconds)
                else if (row.word_count != null && !listening)
                  metric = t('reading.wordCount', { count: row.word_count })
                else if (row.message_count != null)
                  metric = t('practiceArchive.messageCount', { count: row.message_count })
                else if (row.speaking_duration_ms != null) {
                  metric = t('practiceArchive.spokenFor', {
                    duration: formatSpokenDuration(row.speaking_duration_ms, i18n.resolvedLanguage),
                  })
                }
                return (
                  <li key={row.id}>
                    <Link
                      className="study-history-entry"
                      to={`${base}/${row.id}${next.size ? '?' + next : ''}`}
                      aria-labelledby={titleId}
                      aria-disabled={
                        history.isPlaceholderData || search !== debouncedSearch || undefined
                      }
                      onClick={(event) => {
                        if (history.isPlaceholderData || search !== debouncedSearch)
                          event.preventDefault()
                      }}
                    >
                      <div className="study-history-copy">
                        <h3 id={titleId} lang={row.title ? target : undefined} dir="auto">
                          {title}
                        </h3>
                        <div className="study-history-meta">
                          {metric && <span>{metric}</span>}
                          {row.level && (
                            <span
                              className={
                                listening ? 'lesson-level reading-history-level' : 'lesson-level'
                              }
                              aria-label={`${t('reading.level')} ${row.level}`}
                            >
                              {row.level}
                            </span>
                          )}
                        </div>
                        {(mode === 'chat' || mode === 'speaking') &&
                          row.excerpt &&
                          row.excerpt !== title && (
                            <p className="listening-history-excerpt" lang={target} dir="auto">
                              {row.excerpt}
                            </p>
                          )}
                      </div>
                    </Link>
                    <button
                      type="button"
                      className="study-history-delete"
                      disabled={history.isPlaceholderData || search !== debouncedSearch}
                      onClick={() => {
                        setError('')
                        setRemoving(row)
                      }}
                      aria-label={t('listening.deleteNamed', { title })}
                    >
                      {t('listening.delete')}
                    </button>
                  </li>
                )
              }}
            />
            {listening ? (
              pagination
            ) : (
              <footer className="listening-history-footer">
                <span>{t('listening.count', { count: total })}</span>
                <div>
                  <PageSizeSelect
                    value={pageSize}
                    sizes={[5, 10, 25]}
                    label={t('words.perPage')}
                    onChange={(value) => change({ size: value, page: 1 })}
                  />
                  {pagination}
                </div>
              </footer>
            )}
          </>
        )}
        {removing && (
          <ConfirmationDialog
            title={t('listening.delete')}
            kind="delete"
            busy={busy}
            onCancel={() => setRemoving(null)}
            onConfirm={() => void remove()}
          >
            <p>
              {t(listening ? 'listening.deleteConfirm' : 'practiceArchive.deleteConfirm', {
                title: removing.title || titleFallback,
              })}
            </p>
            {error && (
              <p className="studio-error" role="alert">
                {error}
              </p>
            )}
          </ConfirmationDialog>
        )}
      </section>
    </div>
  )
}
