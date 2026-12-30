import { NotebookMessage } from '../components/NotebookMessage'
import { useTopicCounts } from '../hooks/useTopics'
import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LoadingState, PageSkeleton } from '../components/LoadingBar'
import { DayEntryPanel } from '../components/DayEntryPanel'
import { NavigationIcon } from '../components/NavigationIcon'
import { NotebookPageHeading } from '../components/NotebookPageHeading'
import { SegmentedControl } from '../components/SegmentedControl'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useDailyActivity, useDailyStats } from '../hooks/useStats'
import { useWordCounts } from '../hooks/useWords'
import { localDayKey as dayKey } from '../lib/localDayKey'
import { daySummary as summarizeDay } from '../lib/daySummary'
import type { DayEntry, WordCounts } from '../types'
import '../journal.css'
import { ErrorNotice } from '../components/ErrorNotice'

function addDays(d: Date, n: number): Date {
  const result = new Date(d)
  result.setDate(result.getDate() + n)
  return result
}
const fromKey = (key: string) => new Date(`${key}T00:00:00`)

const statuses = ['learned', 'reviewing', 'learning', 'new'] as const
const series = ['learned', 'reviewed', 'practiced'] as const
const seriesLabels = {
  learned: 'stats.learned',
  reviewed: 'insights.reviewed',
  practiced: 'reliability.practiced',
} as const
const actLabels = {
  learned: 'insights.didLearn',
  reviewed: 'insights.didReview',
  practiced: 'insights.didPractice',
} as const
type RhythmDay = { day: string; learned: number; reviewed: number; practiced: number }

/** The chosen period: a line of days for each kind of study, all on the same scale. */
function JournalRhythm({
  rows,
  streak,
  selectedDay,
  describeDay,
  selectDay,
  children,
}: {
  rows: RhythmDay[]
  streak: number
  selectedDay: string
  describeDay: (day: string) => string
  selectDay: (day: string) => void
  /** Chooses the period; it stands beside the title. */
  children: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const chart = useRef<HTMLElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const [tooltip, setTooltip] = useState<{ day: string; x: number; y: number } | null>(null)
  const period = rows.length
  const selectedInChart = rows.some((row) => row.day === selectedDay)
  // A single study in a quiet week does not fill its line.
  const max = Math.max(2, ...rows.flatMap((row) => series.map((field) => row[field])))
  const activeDays = rows.filter((row) => series.some((field) => row[field] > 0)).length
  const shortDate = (day: string) =>
    fromKey(day).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })
  const days = useMemo(() => {
    const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'short' })
    const dateLabel = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' })
    return rows.map((row, i) => {
      const date = fromKey(row.day)
      const showDate = period === 30 ? i % 5 === 0 || i === period - 1 : date.getDate() === 1
      const label = period === 7 ? weekday.format(date) : showDate ? dateLabel.format(date) : ''
      const align = period === 7 ? undefined : i < 5 ? 'start' : i >= period - 5 ? 'end' : undefined
      return { ...row, label, align, summary: describeDay(row.day) }
    })
  }, [rows, period, i18n.language, describeDay])
  const pointed = rows.find((row) => row.day === tooltip?.day)

  useLayoutEffect(() => {
    const card = chart.current
    const tip = bubble.current
    if (!tooltip || !card || !tip) return
    const inset = 8
    const gap = 12
    const right = card.clientWidth - tip.offsetWidth - inset
    const bottom = card.clientHeight - tip.offsetHeight - inset
    const x = tooltip.x + gap <= right ? tooltip.x + gap : tooltip.x - tip.offsetWidth - gap
    const y = tooltip.y + gap <= bottom ? tooltip.y + gap : tooltip.y - tip.offsetHeight - gap
    tip.style.left = `${Math.max(inset, Math.min(x, right))}px`
    tip.style.top = `${Math.max(inset, Math.min(y, bottom))}px`
  }, [tooltip])

  const showTooltip = (day: string, clientX: number, clientY: number) => {
    const bounds = chart.current?.getBoundingClientRect()
    if (bounds) setTooltip({ day, x: clientX - bounds.left, y: clientY - bounds.top })
  }
  const moveDay = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape') {
      setTooltip(null)
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const neighbor =
      event.key === 'ArrowLeft'
        ? event.currentTarget.previousElementSibling
        : event.currentTarget.nextElementSibling
    if (neighbor instanceof HTMLButtonElement && neighbor.dataset.day) {
      selectDay(neighbor.dataset.day)
      neighbor.focus({ preventScroll: true })
    }
  }

  return (
    <section ref={chart} className="insights-chart">
      <div className="book-heading">
        <h2>{t('insights.rhythm')}</h2>
        {children}
      </div>
      <div className="insights-rows">
        <div className="insights-metrics journal-appear" key={period}>
          {series.map((field) => (
            <p key={field}>
              <strong>
                {rows.reduce((sum, row) => sum + row[field], 0).toLocaleString(i18n.language)}
              </strong>{' '}
              <span>{t(seriesLabels[field])}</span>
            </p>
          ))}
        </div>
        <div className="insights-chart-scroll">
          <div
            key={period}
            className="insights-bars journal-appear"
            role="group"
            aria-label={t('insights.rhythm')}
            data-days={period}
            style={{ gridTemplateColumns: `repeat(${period}, minmax(0, 1fr))` }}
            onPointerLeave={() => setTooltip(null)}
          >
            {days.map(({ day, label, align, summary, ...counts }, i) => (
              <button
                key={day}
                type="button"
                data-day={day}
                data-label-align={align}
                className={`insights-bar-day ${selectedDay === day ? 'is-selected' : ''}`}
                tabIndex={selectedDay === day || (!selectedInChart && i === period - 1) ? 0 : -1}
                aria-pressed={selectedDay === day}
                aria-current={i === period - 1 ? 'date' : undefined}
                aria-label={summary}
                onClick={() => selectDay(day)}
                onKeyDown={moveDay}
                onPointerMove={(event) => {
                  if (event.pointerType !== 'touch') showTooltip(day, event.clientX, event.clientY)
                }}
                onFocus={(event) => {
                  if (!event.currentTarget.matches(':focus-visible')) return
                  const rect = event.currentTarget.getBoundingClientRect()
                  showTooltip(day, rect.left + rect.width / 2, rect.top + rect.height / 2)
                }}
                onBlur={() => setTooltip(null)}
              >
                {series.map((field) => (
                  <span key={field} className="insights-bar" aria-hidden="true">
                    {counts[field] > 0 && (
                      <i
                        className={field}
                        style={{ '--amount': counts[field] / max } as CSSProperties}
                      />
                    )}
                  </span>
                ))}
                <span className="insights-bar-label" aria-hidden="true">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="insights-period">
        <span>
          {shortDate(rows[0].day)} — {shortDate(rows[period - 1].day)}
        </span>
        <span>
          {t('desk.activeDays')}{' '}
          <strong>
            {activeDays} / {period}
          </strong>
        </span>
        <span>
          {t('stats.streak')} <strong>{streak.toLocaleString(i18n.language)}</strong>
        </span>
      </div>
      {pointed && (
        <div className="insights-chart-tooltip" ref={bubble} aria-hidden="true">
          <strong>
            {fromKey(pointed.day).toLocaleDateString(i18n.language, {
              day: 'numeric',
              month: 'long',
              weekday: 'long',
            })}
          </strong>
          {series
            .filter((field) => pointed[field] > 0)
            .map((field) => (
              <span key={field}>
                <i className={field} />
                {t(seriesLabels[field])}
                <b>{pointed[field].toLocaleString(i18n.language)}</b>
              </span>
            ))}
          {series.every((field) => !pointed[field]) && <span>{t('insights.restDay')}</span>}
        </div>
      )}
    </section>
  )
}

const RING = { radius: 68, width: 16, gap: 4 }

/** Words or topics by status: a ring, and beside it the statuses that open their entries. */
function JournalInventory({
  counts,
  title,
  list,
}: {
  counts: WordCounts
  title: string
  /** Address of the list without a filter. */
  list: string
}) {
  const { t, i18n } = useTranslation()
  const heading = useId()
  const present = statuses.filter((status) => counts[status] > 0)
  const length = 2 * Math.PI * RING.radius
  const gap = present.length > 1 ? RING.gap : 0
  const parts = present.map((status, i) => ({
    status,
    from: (present.slice(0, i).reduce((sum, s) => sum + counts[s], 0) / counts.total) * length,
    share: (counts[status] / counts.total) * length,
  }))
  const size = 2 * RING.radius + RING.width
  return (
    <div className="journal-inventory-item">
      <div className="journal-ring">
        <svg viewBox={`0 0 ${size} ${size}`} fill="none" aria-hidden="true">
          <g strokeWidth={RING.width} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {!present.length && <circle cx={size / 2} cy={size / 2} r={RING.radius} />}
            {parts.map(({ status, from, share }) => (
              <circle
                key={status}
                className={`journal-status-${status}`}
                cx={size / 2}
                cy={size / 2}
                r={RING.radius}
                strokeDasharray={`${Math.max(2, share - gap)} ${length}`}
                strokeDashoffset={-from}
              />
            ))}
          </g>
        </svg>
        <h3 id={heading}>
          <strong>{counts.total.toLocaleString(i18n.language)}</strong> <span>{title}</span>
        </h3>
      </div>
      <ul>
        {present.map((status) => (
          <li key={status}>
            <Link to={`${list}?status=${status}`} aria-describedby={heading}>
              <i className={`journal-status-${status}`} aria-hidden="true" />
              <span>{t(`learning.${status}`)}</span>
              <strong>{counts[status].toLocaleString(i18n.language)}</strong>
              <NavigationIcon name="next" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function StatsPage() {
  const { t, i18n } = useTranslation()
  const languageId = useLanguageId()
  const course = useCurrentCourse()
  const daily = useDailyStats(languageId)
  const counts = useWordCounts(languageId)
  const topicCounts = useTopicCounts(languageId)
  const today = dayKey(new Date())
  const [period, setPeriod] = useState(7)
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  )
  const [selectedDay, setSelectedDay] = useState(today)
  const [detail, setDetail] = useState<{ kind: 'word' | 'topic'; entry: DayEntry } | null>(null)
  const activity = useDailyActivity(languageId, selectedDay)
  const byDay = useMemo(
    () => new Map((daily.data ?? []).map((row) => [row.day, row])),
    [daily.data],
  )
  const dateLabel = (
    key: string,
    options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
  ) => fromKey(key).toLocaleDateString(i18n.language, options)
  const rows = Array.from({ length: period }, (_, i) => {
    const key = dayKey(addDays(fromKey(today), i - period + 1))
    return {
      day: key,
      learned: byDay.get(key)?.learned ?? 0,
      reviewed: byDay.get(key)?.reviewed ?? 0,
      practiced: byDay.get(key)?.practiced ?? 0,
    }
  })
  const hasActivity = (key: string) =>
    (byDay.get(key)?.learned ?? 0) +
      (byDay.get(key)?.reviewed ?? 0) +
      (byDay.get(key)?.practiced ?? 0) >
    0
  let streak = 0
  // Yesterday's streak remains live until today has ended.
  for (let i = hasActivity(today) ? 0 : 1; hasActivity(dayKey(addDays(fromKey(today), -i))); i++)
    streak++
  const year = month.getFullYear(),
    monthIndex = month.getMonth()
  const first = new Date(year, monthIndex, 1)
  const monthOffset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const cells = Array.from({ length: 42 }, (_, i) => {
    const day = i - monthOffset + 1
    return day > 0 && day <= daysInMonth ? day : null
  })
  const selectedStat = byDay.get(selectedDay)
  const selectDay = (key: string) => {
    setSelectedDay(key)
    const date = fromKey(key)
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
  }
  const selectPeriod = (nextPeriod: number) => {
    setPeriod(nextPeriod)
    if (selectedDay < dayKey(addDays(fromKey(today), 1 - nextPeriod))) selectDay(today)
  }
  const daySummary = (key: string) =>
    summarizeDay(t, dateLabel(key, { dateStyle: 'full' }), byDay.get(key))
  const events = activity.data?.events ?? []
  // The day also counts entries that were deleted since; they have no line of their own.
  const totals = series.map((act) => {
    const listed = events.filter((event) => event.act === act).length
    const total = Math.max(selectedStat?.[act] ?? 0, listed)
    return { act, total, missing: total - listed }
  })
  const missing = totals.reduce((sum, row) => sum + row.missing, 0)
  const emptyDay = totals.every((row) => row.total === 0)
  const clock = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' })

  if (daily.isLoading || counts.isLoading)
    return <PageSkeleton label={t('common.loading')} heading />
  if (daily.isError || counts.isError)
    return (
      <NotebookMessage art="error" role="alert" text={t('desk.loadError')}>
        <button
          className="btn-secondary"
          onClick={() => {
            void daily.refetch()
            void counts.refetch()
          }}
        >
          {t('insights.retry')}
        </button>
      </NotebookMessage>
    )

  return (
    <div className="notebook-spread insights journal">
      <NotebookPageHeading title={t('insights.title')} />
      <div className="open-book is-even insights-lower">
        <section className="book-side is-plain insights-calendar">
          <h2 className="sr-only">{t('insights.calendar')}</h2>
          <div className="insights-month-nav">
            <button
              className="journal-arrow"
              aria-label={t('insights.prevMonth')}
              onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}
            >
              <NavigationIcon name="previous" />
            </button>
            <h3>{month.toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })}</h3>
            <button
              className="journal-arrow"
              disabled={dayKey(first) >= today.slice(0, 7) + '-01'}
              aria-label={t('insights.nextMonth')}
              onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}
            >
              <NavigationIcon name="next" />
            </button>
          </div>
          <div className="insights-calendar-grid">
            {Array.from({ length: 7 }, (_, i) => (
              <span className="insights-weekday" key={i}>
                {addDays(new Date(2024, 0, 1), i).toLocaleDateString(i18n.language, {
                  weekday: 'short',
                })}
              </span>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <span key={`blank-${i}`} />
              const key = dayKey(new Date(year, monthIndex, day))
              const stat = byDay.get(key)
              const amount = (stat?.learned ?? 0) + (stat?.reviewed ?? 0) + (stat?.practiced ?? 0)
              const intensity =
                amount === 0 ? 0 : amount < 5 ? 1 : amount < 15 ? 2 : amount < 30 ? 3 : 4
              return (
                <button
                  key={key}
                  disabled={key > today}
                  className={`intensity-${intensity} ${key === selectedDay ? 'is-selected' : ''}`}
                  aria-pressed={key === selectedDay}
                  aria-current={key === today ? 'date' : undefined}
                  aria-label={daySummary(key)}
                  onClick={() => selectDay(key)}
                >
                  {day}
                </button>
              )
            })}
          </div>
          <div className="insights-calendar-footer">
            <button onClick={() => selectDay(today)}>{t('desk.today')}</button>
            <div aria-hidden="true">
              <span>{t('insights.less')}</span>
              {[0, 1, 2, 3, 4].map((n) => (
                <i key={n} className={`intensity-${n}`} />
              ))}
              <span>{t('insights.more')}</span>
            </div>
          </div>
        </section>
        <section
          className="book-page insights-day"
          aria-label={t('insights.dayDetail')}
          aria-busy={activity.isLoading}
        >
          <header className="insights-day-heading">
            <div>
              <h2>{t('insights.dayDetail')}</h2>
              <h3>
                <time dateTime={selectedDay}>
                  {dateLabel(selectedDay, {
                    day: 'numeric',
                    month: 'long',
                    weekday: 'long',
                    year: selectedDay.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
                  })}
                </time>
              </h3>
            </div>
            <div>
              <button
                className="journal-arrow"
                aria-label={t('insights.prevDay')}
                onClick={() => selectDay(dayKey(addDays(fromKey(selectedDay), -1)))}
              >
                <NavigationIcon name="previous" />
              </button>
              <button
                className="journal-arrow"
                disabled={selectedDay >= today}
                aria-label={t('insights.nextDay')}
                onClick={() => selectDay(dayKey(addDays(fromKey(selectedDay), 1)))}
              >
                <NavigationIcon name="next" />
              </button>
            </div>
          </header>
          <div className="journal-day-content" aria-live="polite">
            {activity.isLoading ? (
              <LoadingState label={t('common.loading')} />
            ) : activity.isError ? (
              <NotebookMessage art="error" role="alert" inset text={t('desk.loadError')}>
                <button className="btn-secondary" onClick={() => void activity.refetch()}>
                  {t('insights.retry')}
                </button>
              </NotebookMessage>
            ) : emptyDay ? (
              <NotebookMessage
                art="quiet"
                level="h4"
                inset
                title={t('insights.restDay')}
                text={t('insights.emptyDay')}
              />
            ) : (
              <div className="insights-word-groups">
                <p className="journal-totals">
                  {totals
                    .filter((row) => row.total > 0)
                    .map((row) => (
                      <span key={row.act}>
                        <i className={row.act} aria-hidden="true" />
                        {t(actLabels[row.act])} <span className="journal-count">{row.total}</span>
                      </span>
                    ))}
                </p>
                <ol className="timeline">
                  {events.map((event) => (
                    <li
                      key={`${event.act}-${event.act === 'practiced' ? event.mode : `${event.kind}-${event.entry.id}`}-${event.at}`}
                      className={`is-${event.act}`}
                    >
                      <time dateTime={event.at}>{clock.format(new Date(event.at))}</time>
                      {event.act === 'practiced' ? (
                        <div className="insights-event">
                          <strong>
                            {t(`studio.modes.${event.mode}`, {
                              defaultValue: t('reliability.practiced'),
                            })}
                          </strong>
                          <span>{t(actLabels.practiced)}</span>
                        </div>
                      ) : (
                        <button
                          className="insights-event insights-word"
                          onClick={() => setDetail({ kind: event.kind, entry: event.entry })}
                        >
                          <strong>{event.entry.title}</strong>
                          <span>
                            {t(actLabels[event.act])} ·{' '}
                            {t(
                              event.kind === 'word' ? 'insights.wordEntry' : 'insights.topicEntry',
                            )}
                          </span>
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                {missing > 0 && (
                  <p className="journal-history-note">
                    {t('insights.unavailableEntries', { n: missing })}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
      <JournalRhythm
        rows={rows}
        streak={streak}
        selectedDay={selectedDay}
        describeDay={daySummary}
        selectDay={selectDay}
      >
        <SegmentedControl
          className="insights-segments"
          label={t('insights.period')}
          value={period}
          onChange={selectPeriod}
          options={[7, 30, 90].map((n) => ({ value: n, label: t('insights.days', { n }) }))}
        />
      </JournalRhythm>
      <section className="insights-progress">
        <div className="book-heading">
          <h2>{t('insights.collection')}</h2>
        </div>
        {counts.data && (
          <JournalInventory counts={counts.data} title={t('nav.words')} list="../words" />
        )}
        {topicCounts.isLoading ? (
          <LoadingState label={t('common.loading')} />
        ) : topicCounts.isError ? (
          <ErrorNotice onRetry={() => void topicCounts.refetch()}>
            {t('desk.loadError')}
          </ErrorNotice>
        ) : (
          topicCounts.data && (
            <JournalInventory counts={topicCounts.data} title={t('nav.topics')} list="../topics" />
          )
        )}
      </section>
      {detail && course && (
        <DayEntryPanel
          kind={detail.kind}
          entry={detail.entry}
          course={course}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  )
}
