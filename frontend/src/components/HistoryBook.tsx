import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import '../history-book.css'
import { localDayKey } from '../lib/localDayKey'
import { Modal } from './Modal'
import { NavigationIcon } from './NavigationIcon'
import { NotebookPageHeading } from './NotebookPageHeading'
import { ReadingSelect } from './ReadingSelect'
import SearchField from './SearchField'
import { StudyBackControl } from './StudyBackControl'

export type HistoryOrder = 'newest' | 'oldest'

/** A finished practice as it stands in the list. */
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
}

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
  /** Shown in place of the records, for example when there are none. */
  message?: ReactNode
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
  const openName = openLabel ?? t('practiceArchive.reopen')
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
  return (
    <div className="reading-page history-page" data-study-mode={mode}>
      <StudyBackControl to={backTo} />
      <NotebookPageHeading title={heading} />
      <div className={`open-book is-even history-book${message ? ' is-empty' : ''}`}>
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
          {message ??
            Array.from(months, ([title, entries]) => (
              <section key={title} className="history-month">
                <h2>{title}</h2>
                <ol className="timeline">
                  {entries.map((record) => {
                    const date = new Date(record.timestamp)
                    const current = record === selected
                    return (
                      <li key={record.id} className={current ? 'is-current' : undefined}>
                        <time dateTime={record.timestamp}>
                          {localDayKey(date) === today ? t('desk.today') : day.format(date)}
                          {record.showTime && ` · ${time.format(date)}`}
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
                            if (!window.matchMedia('(min-width: 60rem)').matches) setOpen(true)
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
