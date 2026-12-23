import { NotebookMessage } from '../components/NotebookMessage'
import { useTopicCounts } from '../hooks/useTopics'
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LoadingState, PageSkeleton } from '../components/LoadingBar'
import { DayEntryModal } from '../components/DayEntryModal'
import { NavigationIcon } from '../components/NavigationIcon'
import { NotebookPageHeading } from '../components/NotebookPageHeading'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useDailyActivity, useDailyStats } from '../hooks/useStats'
import { useWordCounts } from '../hooks/useWords'
import { localDayKey as dayKey } from '../lib/localDayKey'
import { daySummary as summarizeDay } from '../lib/daySummary'
import type { DayEntry, WordCounts } from '../types'
import '../journal.css'

function addDays(d: Date, n: number): Date {
  const result = new Date(d)
  result.setDate(result.getDate() + n)
  return result
}
const fromKey = (key: string) => new Date(`${key}T00:00:00`)

const statuses = ['learned', 'reviewing', 'learning', 'new'] as const
const series = ['learned', 'reviewed', 'practiced'] as const
type RhythmDay = { day: string; learned: number; reviewed: number; practiced: number }

function JournalRhythm({
  rows,
  selectedDay,
  describeDay,
  selectDay,
}: {
  rows: RhythmDay[]
  selectedDay: string
  describeDay: (day: string) => string
  selectDay: (day: string) => void
}) {
  const { t, i18n } = useTranslation()
  const chart = useRef<HTMLElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const [tooltip, setTooltip] = useState<{ day: string; x: number; y: number } | null>(null)
  const period = rows.length
  const selectedInChart = rows.some((row) => row.day === selectedDay)
  const max = Math.max(1, ...rows.flatMap((row) => series.map((field) => row[field])))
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
  const tooltipText = days.find((day) => day.day === tooltip?.day)?.summary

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
  }, [tooltip, tooltipText])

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
    <section ref={chart} className="insights-paper insights-chart">
      <h2 className="notebook-section-title">{t('insights.rhythm')}</h2>
      <div className="insights-legend">
        <span>
          <i className="learned" />
          {t('stats.learned')}
        </span>
        <span>
          <i className="reviewed" />
          {t('insights.reviewed')}
        </span>
        <span>
          <i className="practiced" />
          {t('reliability.practiced')}
        </span>
      </div>
      <div className="insights-chart-frame">
        <div className="insights-chart-scale">
          <span>{max.toLocaleString(i18n.language)}</span>
          <span>0</span>
        </div>
        <div className="insights-chart-scroll">
          <div
            className="insights-bars"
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
                <span className="insights-bar-pair" aria-hidden="true">
                  {series
                    .filter((field) => counts[field] > 0)
                    .map((field) => (
                      <i
                        key={field}
                        className={field}
                        style={{ height: `${(counts[field] / max) * 100}%` }}
                      />
                    ))}
                </span>
                <span className="insights-bar-label" aria-hidden="true">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {tooltipText && (
        <div className="insights-chart-tooltip" ref={bubble} aria-hidden="true">
          {tooltipText}
        </div>
      )}
    </section>
  )
}

function JournalInventory({ counts, title }: { counts: WordCounts; title: string }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="journal-inventory-item">
      <h3>
        <strong>{counts.total.toLocaleString(i18n.language)}</strong>
        <span>{title}</span>
      </h3>
      <div className="journal-distribution" aria-hidden="true">
        {statuses.map((status) => (
          <span
            key={status}
            className={`journal-status-${status}`}
            style={{ width: `${counts.total ? (counts[status] / counts.total) * 100 : 0}%` }}
          />
        ))}
      </div>
      <dl>
        {statuses
          .filter((status) => counts[status] > 0)
          .map((status) => (
            <div key={status}>
              <dt>
                <i className={`journal-status-${status}`} aria-hidden="true" />
                {t(`learning.${status}`)}
              </dt>
              <dd>{counts[status].toLocaleString(i18n.language)}</dd>
            </div>
          ))}
      </dl>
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
  const learned = rows.reduce((total, row) => total + row.learned, 0)
  const reviewed = rows.reduce((total, row) => total + row.reviewed, 0)
  const activeDays = rows.filter((row) => row.learned + row.reviewed + row.practiced > 0).length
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
  const groups = [
    {
      mode: 'learn',
      title: t('stats.learned'),
      total: selectedStat?.learned ?? 0,
      words: activity.data?.learned_words ?? [],
      topics: activity.data?.learned_topics ?? [],
    },
    {
      mode: 'review',
      title: t('insights.reviewed'),
      total: selectedStat?.reviewed ?? 0,
      words: activity.data?.reviewed_words ?? [],
      topics: activity.data?.reviewed_topics ?? [],
    },
  ]
  const practiceModes = [...new Set(activity.data?.practice_modes ?? [])]
  const emptyDay =
    groups.every((group) => group.total === 0 && group.words.length + group.topics.length === 0) &&
    (selectedStat?.practiced ?? 0) === 0 &&
    practiceModes.length === 0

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
      <section className="insights-overview" aria-label={t('insights.period')}>
        <div className="insights-toolbar">
          <span>
            {dateLabel(rows[0].day)} — {dateLabel(today)}
          </span>
          <div className="insights-segments" role="group" aria-label={t('insights.period')}>
            {[7, 30, 90].map((n) => (
              <button key={n} aria-pressed={period === n} onClick={() => selectPeriod(n)}>
                {t('insights.days', { n })}
              </button>
            ))}
          </div>
        </div>
        <div className="insights-metrics">
          <div>
            <span>{t('stats.learned')}</span>
            <strong>{learned.toLocaleString(i18n.language)}</strong>
          </div>
          <div>
            <span>{t('insights.reviewed')}</span>
            <strong>{reviewed.toLocaleString(i18n.language)}</strong>
          </div>
          <div>
            <span>{t('desk.activeDays')}</span>
            <strong>
              {activeDays}
              <em> / {period}</em>
            </strong>
          </div>
        </div>
      </section>
      <div className="insights-layout">
        <div className="insights-lower">
          <section className="insights-paper insights-calendar">
            <h2 className="notebook-section-title">{t('insights.calendar')}</h2>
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
            className="insights-paper insights-day"
            aria-label={t('insights.dayDetail')}
            aria-busy={activity.isLoading}
          >
            <h2 className="notebook-section-title">{t('insights.dayDetail')}</h2>
            <div className="insights-day-heading">
              <h3>
                <time dateTime={selectedDay}>
                  {dateLabel(selectedDay, { day: 'numeric', month: 'long', year: 'numeric' })}
                </time>
                <small>{dateLabel(selectedDay, { weekday: 'long' })}</small>
              </h3>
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
            </div>
            {!emptyDay && (
              <div className="insights-day-totals">
                <span>
                  <strong>{selectedStat?.learned ?? 0}</strong> {t('stats.learned')}
                </span>
                <span>
                  <strong>{selectedStat?.reviewed ?? 0}</strong> {t('insights.reviewed')}
                </span>
                <span>
                  <strong>{selectedStat?.practiced ?? 0}</strong> {t('reliability.practiced')}
                </span>
              </div>
            )}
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
                  {groups.map((group) => (
                    <section key={group.mode}>
                      <h4>
                        {group.title}
                        <span className="journal-count">
                          {Math.max(group.total, group.words.length + group.topics.length)}
                        </span>
                      </h4>
                      {group.words.map((word) => (
                        <button
                          key={word.id}
                          className="insights-word"
                          onClick={() => setDetail({ kind: 'word', entry: word })}
                        >
                          <span className="journal-entry-kind">{t('insights.wordEntry')}</span>
                          <strong>{word.title}</strong>
                          <span>{word.detail ?? ''}</span>
                        </button>
                      ))}
                      {group.topics.map((topic) => (
                        <button
                          key={topic.id}
                          className="insights-word journal-topic"
                          onClick={() => setDetail({ kind: 'topic', entry: topic })}
                        >
                          <span className="journal-entry-kind">{t('insights.topicEntry')}</span>
                          <strong>{topic.title}</strong>
                          {topic.level && (
                            <span className="notebook-entry-chip bg-sage-50">{topic.level}</span>
                          )}
                        </button>
                      ))}
                      {group.total > group.words.length + group.topics.length ? (
                        <p className="journal-history-note">
                          {t('insights.unavailableEntries', {
                            n: group.total - group.words.length - group.topics.length,
                          })}
                        </p>
                      ) : (
                        group.words.length + group.topics.length === 0 && (
                          <p className="insights-footnote">{t('insights.noEntries')}</p>
                        )
                      )}
                    </section>
                  ))}
                  {practiceModes.length > 0 && (
                    <section className="journal-practices">
                      <h4>{t('reliability.practiced')}</h4>
                      <ul>
                        {practiceModes.map((mode) => (
                          <li key={mode}>
                            {t(`studio.modes.${mode}`, {
                              defaultValue: t('reliability.practiced'),
                            })}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {practiceModes.length === 0 && (selectedStat?.practiced ?? 0) > 0 && (
                    <section className="journal-practices">
                      <h4>{t('reliability.practiced')}</h4>
                      <p className="journal-history-note">
                        {t('insights.unavailableEntries', { n: selectedStat?.practiced })}
                      </p>
                    </section>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
        <JournalRhythm
          rows={rows}
          selectedDay={selectedDay}
          describeDay={daySummary}
          selectDay={selectDay}
        />
        <section className="insights-progress insights-paper">
          <h2 className="notebook-section-title">{t('insights.collection')}</h2>
          {counts.data && <JournalInventory counts={counts.data} title={t('nav.words')} />}
          {topicCounts.isLoading ? (
            <LoadingState label={t('common.loading')} />
          ) : topicCounts.isError ? (
            <div role="alert" className="journal-inventory-error">
              <p>{t('desk.loadError')}</p>
              <button className="btn-secondary" onClick={() => void topicCounts.refetch()}>
                {t('insights.retry')}
              </button>
            </div>
          ) : (
            topicCounts.data && (
              <JournalInventory counts={topicCounts.data} title={t('nav.topics')} />
            )
          )}
          <div className="insights-streak">
            <strong>{streak.toLocaleString(i18n.language)}</strong>
            <span>{t('stats.streak')}</span>
          </div>
        </section>
      </div>
      {detail && course && (
        <DayEntryModal
          kind={detail.kind}
          entry={detail.entry}
          course={course}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  )
}
