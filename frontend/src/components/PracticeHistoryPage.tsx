import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  practiceApi,
  practiceKey,
  practicePath,
  type ArchivedPracticeMode,
  type PracticeHistory,
  type PracticeHistoryQuery,
  type PracticeSession,
} from '../api/practice'
import { AudioPlayer } from './AudioPlayer'
import {
  HistoryBook,
  HistoryFooter,
  HistoryPager,
  type HistoryMessage,
  type HistoryRecord,
} from './HistoryBook'
import { ConfirmationDialog } from './ConfirmationDialog'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { formatPlaybackTime } from '../lib/playback'
import { useHistoryParams } from '../hooks/useHistoryParams'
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
  const { params, search, debouncedSearch, sort, page, pageSize, change } = useHistoryParams(
    listening ? 8 : 5,
    listening,
  )
  const requestedStatus = params.get('status')
  const status =
    !listening && (requestedStatus === 'active' || requestedStatus === 'completed')
      ? requestedStatus
      : null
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
  const message: HistoryMessage | undefined = history.isError
    ? { failed: t('studio.error'), onRetry: () => void history.refetch() }
    : history.isPending
      ? 'loading'
      : total
        ? undefined
        : filtered
          ? { noMatches: t('listening.noMatches') }
          : {
              title: t(listening ? 'listening.empty' : 'practiceArchive.empty'),
              text: t(
                listening
                  ? 'listening.emptyHint'
                  : mode === 'shadowing' || mode === 'pronunciation'
                    ? 'practiceArchive.emptyHint'
                    : 'practiceArchive.savedHint',
              ),
            }
  const rowOf = (record: HistoryRecord) =>
    history.data?.items.find((row) => String(row.id) === record.id)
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
          const unfinished = !listening && row.status === 'active'
          return {
            id: String(row.id),
            title: row.title || titleFallback,
            lang: row.title ? target : undefined,
            timestamp: historyTimestamp(row),
            metric: metric(row),
            level: row.level,
            result: unfinished ? t('studio.active') : undefined,
            openLabel: unfinished ? t('practiceArchive.continue') : undefined,
            href: `${base}/${row.id}${params.size ? '?' + params : ''}`,
          }
        })}
        disabled={stale}
        deleteLabel={(record) => t('listening.deleteNamed', { title: record.title })}
        onDelete={(record) => {
          setError('')
          setRemoving(rowOf(record) ?? null)
        }}
        preview={(record) => (
          <PracticePreview
            key={record.id}
            courseId={courseId}
            id={record.id}
            title={record.title}
            duration={rowOf(record)?.audio_duration_seconds}
            mode={mode}
            lang={target}
          />
        )}
        footer={
          listening ? (
            <HistoryPager
              label={heading}
              page={currentPage}
              pages={Math.max(1, Math.ceil(total / pageSize))}
              onPage={(value) => change({ page: value })}
            />
          ) : (
            <HistoryFooter
              label={heading}
              total={total}
              page={currentPage}
              pageSize={pageSize}
              onChange={change}
            />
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

/** Played without opening it; the text and the questions stay hidden. */
function ListeningPreview({
  courseId,
  session,
  title,
  duration,
}: {
  courseId: number
  session: PracticeSession
  title: string
  duration: number
}) {
  const { t } = useTranslation()
  const audioRef = useRef<HTMLAudioElement>(null)
  const [speed, setSpeed] = useState(1)
  const [reloads, setReloads] = useState(0)
  const { state } = session
  const results = (state.results ?? []).filter(Boolean)
  return (
    <div className="history-listening">
      {session.has_audio ? (
        <AudioPlayer
          key={reloads}
          src={`${practicePath(courseId, 'listening')}/${session.id}/audio`}
          title={title}
          audioRef={audioRef}
          speed={speed}
          knownDuration={duration}
          onSpeed={setSpeed}
          onReload={() => setReloads((count) => count + 1)}
        />
      ) : (
        <p>{t('listening.noAudio')}</p>
      )}
      <p>
        {results.length
          ? t('reading.scoreSummary', {
              count: results.filter((result) => result.correct).length,
              total: state.material?.questions.length ?? results.length,
            })
          : t('listening.transcriptLater')}
      </p>
    </div>
  )
}

/** The beginning of a record. A listening keeps its text until it is opened. */
function PracticePreview({
  courseId,
  id,
  title,
  duration,
  mode,
  lang,
}: {
  courseId: number
  id: string
  title: string
  /** Of a listening, in seconds. */
  duration?: number | null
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
  if (mode === 'listening')
    return (
      <ListeningPreview
        courseId={courseId}
        session={session.data}
        title={title}
        duration={duration ?? 0}
      />
    )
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
