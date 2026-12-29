import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import '../history-book.css'
import { localDayKey } from '../lib/localDayKey'
import { Modal } from './Modal'
import { NavigationIcon } from './NavigationIcon'
import { MessageArtwork, MessageBook, MessageCopy } from './NotebookMessage'
import { NotebookPageHeading } from './NotebookPageHeading'
import { ReadingSelect } from './ReadingSelect'
import SearchField from './SearchField'
import { StudyBackControl } from './StudyBackControl'
import { HISTORY_PAGE_SIZES } from '../hooks/useHistoryParams'
import { PageSizeSelect } from './PageSizeSelect'

export type HistoryOrder = 'newest' | 'oldest'

/** A practice as it stands in the list. */
export interface HistoryRecord {
  id: string
  title: string
  lang?: string
  timestamp: string
  /** Shows the hour in the list too, where one day can hold many records. */
  showTime?: boolean
  /** Its measure, such as a number of words or a duration. */
  metric?: string
  level?: string | null
  result?: string
  /** Where it opens again, unless the page opens it itself. */
  href?: string
  /** On the button that opens it, unless all records have the same. */
  openLabel?: string
}

/** Why there are no records to show: still loading, none kept yet, none found, or a failure. */
export type HistoryMessage =
  | 'loading'
  | { title: string; text: string }
  | { noMatches: string }
  | { failed: string; onRetry: () => void }

const dayKey = (record: HistoryRecord) => localDayKey(new Date(record.timestamp))

function RecordFacts({ record }: { record: HistoryRecord }) {
  const { t } = useTranslation()
  return (
    <span className="study-history-meta">
      {record.metric && <span>{record.metric}</span>}
      {record.level && (
        <span className="lesson-level" aria-label={`${t('reading.level')} ${record.level}`}>
          {record.level}
        </span>
      )}
      {record.result && <span>{record.result}</span>}
    </span>
  )
}

/** The history of every study area: its records along a timeline, and the chosen one beside them. */
export function HistoryBook({
  mode,
  heading,
  backTo,
  busy,
  tools,
  message,
  records,
  disabled = false,
  deleteLabel,
  onDelete,
  openLabel,
  onOpen,
  preview,
  footer,
}: {
  mode: string
  heading: string
  backTo: string
  busy: boolean
  /** Left out while there is nothing to search. */
  tools?:
    | {
        search: string
        searchLabel: string
        maxLength: number
        onSearch: (value: string) => void
        order: HistoryOrder
        onOrder: (value: HistoryOrder) => void
      }
    | null
    | false
  /** Shown in place of the records. */
  message?: HistoryMessage
  records: HistoryRecord[]
  /** The shown records belong to an earlier search. */
  disabled?: boolean
  deleteLabel?: (record: HistoryRecord) => string
  /** Left out where records cannot be deleted. */
  onDelete?: (record: HistoryRecord) => void
  openLabel?: string
  onOpen?: (record: HistoryRecord) => void
  preview: (record: HistoryRecord) => ReactNode
  footer?: ReactNode
}) {
  const { t, i18n } = useTranslation()
  // In the address, so that Back finds the same record.
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const selected = records.find((record) => record.id === params.get('record')) ?? records[0]
  const month = new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: 'long', year: 'numeric' })
  const day = new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: 'numeric', month: 'long' })
  const today = localDayKey(new Date())
  const months = new Map<string, HistoryRecord[]>()
  for (const record of records) {
    const key = month.format(new Date(record.timestamp))
    months.set(key, [...(months.get(key) ?? []), record])
  }
  const time = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: 'short' })
  const openName = selected?.openLabel ?? openLabel ?? t('practiceArchive.reopen')
  const actions = selected && (
    <>
      {onDelete && (
        <button
          type="button"
          className="btn-secondary study-history-delete"
          disabled={disabled}
          aria-label={deleteLabel?.(selected)}
          onClick={() => {
            setOpen(false)
            onDelete(selected)
          }}
        >
          <NavigationIcon name="delete" />
          {t('common.delete')}
        </button>
      )}
      {selected.href ? (
        <Link
          className="btn-primary study-history-open"
          to={selected.href}
          aria-disabled={disabled || undefined}
          onClick={(event) => {
            if (disabled) event.preventDefault()
          }}
        >
          {openName}
        </Link>
      ) : (
        <button
          type="button"
          className="btn-primary study-history-open"
          disabled={disabled}
          onClick={() => {
            setOpen(false)
            onOpen?.(selected)
          }}
        >
          {openName}
        </button>
      )}
    </>
  )
  const notice =
    !message || message === 'loading'
      ? undefined
      : 'failed' in message
        ? {
            art: 'error' as const,
            role: 'alert' as const,
            text: message.failed,
            children: (
              <button type="button" className="btn-secondary" onClick={message.onRetry}>
                {t('insights.retry')}
              </button>
            ),
          }
        : 'noMatches' in message
          ? { art: 'search' as const, title: message.noMatches }
          : { art: 'history' as const, ...message }
  if (notice && !tools)
    return (
      <div className="reading-page history-page" data-study-mode={mode}>
        <StudyBackControl to={backTo} />
        <NotebookPageHeading title={heading} />
        <MessageBook {...notice} />
      </div>
    )
  return (
    <div className="reading-page history-page" data-study-mode={mode}>
      <StudyBackControl to={backTo} />
      <NotebookPageHeading title={heading} />
      <div className="open-book is-even history-book">
        <section
          className="book-side is-plain"
          data-list-start
          tabIndex={-1}
          aria-label={heading}
          aria-busy={busy}
        >
          {tools && (
            <div className="history-tools">
              <SearchField
                maxLength={tools.maxLength}
                value={tools.search}
                aria-label={tools.searchLabel}
                placeholder={tools.searchLabel}
                onChange={(event) => tools.onSearch(event.target.value)}
              />
              <ReadingSelect
                label={t('listening.sort')}
                value={tools.order}
                options={(['newest', 'oldest'] as const).map((order) => ({
                  value: order,
                  label: t(`listening.${order}`),
                }))}
                onChange={(order) => tools.onOrder(order === 'oldest' ? 'oldest' : 'newest')}
              />
            </div>
          )}
          {message === 'loading' && <p role="status">{t('common.loading')}</p>}
          {notice && <MessageArtwork art={notice.art} />}
          {!message &&
            Array.from(months, ([title, entries]) => (
              <section key={title} className="history-month">
                <h2>{title}</h2>
                <ol className="timeline">
                  {entries.map((record, index) => {
                    const date = new Date(record.timestamp)
                    const key = dayKey(record)
                    const newDay = index === 0 || key !== dayKey(entries[index - 1])
                    const current = record === selected
                    return (
                      <li
                        key={record.id}
                        className={`${newDay ? 'is-new-day' : ''} ${current ? 'is-current' : ''}`}
                      >
                        {/* Written once a day; screen readers hear it with every record. */}
                        <time
                          dateTime={record.timestamp}
                          className={newDay || record.showTime ? undefined : 'sr-only'}
                        >
                          <span className={newDay ? undefined : 'sr-only'}>
                            {key === today ? t('desk.today') : day.format(date)}
                            {record.showTime && ' · '}
                          </span>
                          {record.showTime && time.format(date)}
                        </time>
                        <button
                          type="button"
                          className="study-history-entry"
                          aria-pressed={current}
                          disabled={disabled}
                          onClick={() => {
                            const next = new URLSearchParams(params)
                            next.set('record', record.id)
                            setParams(next, { replace: true })
                            if (!window.matchMedia('(width >= 60rem)').matches) setOpen(true)
                          }}
                        >
                          <strong lang={record.lang} dir="auto">
                            {record.title}
                          </strong>
                          <RecordFacts record={record} />
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
          {!message && footer}
        </section>
        {message && <div className="book-page">{notice && <MessageCopy {...notice} />}</div>}
        {!message && selected && (
          <article className="book-page history-record" aria-label={selected.title}>
            <header>
              <h2 className="book-title" lang={selected.lang} dir="auto">
                {selected.title}
              </h2>
              <p className="book-kicker">
                <time dateTime={selected.timestamp}>
                  {new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                    dateStyle: 'long',
                    timeStyle: 'short',
                  }).format(new Date(selected.timestamp))}
                </time>
              </p>
              <RecordFacts record={selected} />
            </header>
            <div className="history-preview">{preview(selected)}</div>
            <div className="book-actions">{actions}</div>
          </article>
        )}
      </div>
      {open && selected && (
        <Modal
          title={selected.title}
          onClose={() => setOpen(false)}
          maxWidth="max-w-lg"
          footer={actions}
        >
          <div className="dialog-stack">
            <RecordFacts record={selected} />
            <div className="history-preview">{preview(selected)}</div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export function HistoryPager({
  label,
  page,
  pages,
  onPage,
}: {
  label: string
  page: number
  pages: number
  onPage: (page: number) => void
}) {
  const { t } = useTranslation()
  if (pages <= 1 && page <= 1) return null
  return (
    <nav className="history-pager" aria-label={label}>
      <button
        type="button"
        className="btn-icon pager-arrow"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        aria-label={t('words.previousPage')}
      >
        <NavigationIcon name="previous" />
      </button>
      <span>
        {page} / {pages}
      </span>
      <button
        type="button"
        className="btn-icon pager-arrow"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        aria-label={t('words.nextPage')}
      >
        <NavigationIcon name="next" />
      </button>
    </nav>
  )
}

/** How many records there are, how many are shown at once, and the pages. */
export function HistoryFooter({
  label,
  total,
  page,
  pageSize,
  onChange,
}: {
  label: string
  total: number
  page: number
  pageSize: number
  onChange: (values: { page: number; size?: number }) => void
}) {
  const { t } = useTranslation()
  return (
    <footer className="history-footer">
      <span>{t('listening.count', { count: total })}</span>
      <div>
        <PageSizeSelect
          value={pageSize}
          sizes={HISTORY_PAGE_SIZES}
          label={t('words.perPage')}
          onChange={(size) => onChange({ size, page: 1 })}
        />
        <HistoryPager
          label={label}
          page={page}
          pages={Math.max(1, Math.ceil(total / pageSize))}
          onPage={(value) => onChange({ page: value })}
        />
      </div>
    </footer>
  )
}
