import { useTopicCounts } from '../hooks/useTopics'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LoadingState } from '../components/LoadingBar'
import { Modal } from '../components/Modal'
import { WordCardContent } from '../components/WordCardContent'
import { TopicNotebookDetail } from '../components/NotebookDetail'
import { NavigationIcon } from '../components/NavigationIcon'
import { orderMeanings } from '../lib/orderMeanings'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useDailyActivity, useDailyStats } from '../hooks/useStats'
import { useWordCounts } from '../hooks/useWords'
import { courseSlug } from '../lib/courseSlug'
import { localDayKey as dayKey } from '../lib/localDayKey'
import type { Topic, Word, WordCounts } from '../types'
import '../journal.css'

function addDays(d: Date, n: number): Date {
  const result = new Date(d)
  result.setDate(result.getDate() + n)
  return result
}
const fromKey = (key: string) => new Date(`${key}T00:00:00`)

const statuses = ['learned', 'reviewing', 'learning', 'new'] as const

function JournalInventory({ counts, title, to, link }: { counts: WordCounts; title: string; to: string; link: string }) {
  const { t, i18n } = useTranslation()
  return <div className="journal-inventory-item">
    <h3><strong>{counts.total.toLocaleString(i18n.language)}</strong><span>{title}</span></h3>
    <div className="journal-distribution" aria-hidden="true">
      {statuses.map(status => <span key={status} className={`journal-status-${status}`} style={{ width: `${counts.total ? counts[status] / counts.total * 100 : 0}%` }}/>) }
    </div>
    <dl>{statuses.map(status => <div key={status}><dt><i className={`journal-status-${status}`} aria-hidden="true"/>{t(`learning.${status}`)}</dt><dd>{counts[status].toLocaleString(i18n.language)}</dd></div>)}</dl>
    <Link className="insights-text-link journal-inventory-link" to={to}>{link}<NavigationIcon name="back"/></Link>
  </div>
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
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDay, setSelectedDay] = useState(today)
  const [detail, setDetail] = useState<Word | null>(null)
  const [topicDetail, setTopicDetail] = useState<Topic | null>(null)
  const activity = useDailyActivity(languageId, selectedDay)
  const byDay = useMemo(() => new Map((daily.data ?? []).map(row => [row.day, row])), [daily.data])
  const dateLabel = (key: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => fromKey(key).toLocaleDateString(i18n.language, options)
  const rows = Array.from({ length: period }, (_, i) => {
    const key = dayKey(addDays(fromKey(today), i - period + 1))
    return { day: key, learned: byDay.get(key)?.learned ?? 0, reviewed: byDay.get(key)?.reviewed ?? 0, practiced: byDay.get(key)?.practiced ?? 0 }
  })
  const sum = (field: 'learned' | 'reviewed', offset: number) => Array.from({ length: period }, (_, i) => byDay.get(dayKey(addDays(fromKey(today), -offset - i)))?.[field] ?? 0).reduce((a, b) => a + b, 0)
  const learned = sum('learned', 0)
  const reviewed = sum('reviewed', 0)
  const activeDays = rows.filter(row => row.learned + row.reviewed + row.practiced > 0).length
  const hasActivity = (key: string) => (byDay.get(key)?.learned ?? 0) + (byDay.get(key)?.reviewed ?? 0) + (byDay.get(key)?.practiced ?? 0) > 0
  let streak = 0
  // Yesterday's streak remains live until today has ended.
  for (let i = hasActivity(today) ? 0 : 1; hasActivity(dayKey(addDays(fromKey(today), -i))); i++) streak++
  const max = Math.max(1, ...rows.flatMap(row => [row.learned, row.reviewed, row.practiced]))
  const base = course ? `/languages/${courseSlug(course)}` : '/languages'
  const year = month.getFullYear(), monthIndex = month.getMonth()
  const first = new Date(year, monthIndex, 1)
  const monthOffset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const cells = Array.from({ length: 42 }, (_, i) => {
    const day = i - monthOffset + 1
    return day > 0 && day <= daysInMonth ? day : null
  })
  const selectedStat = byDay.get(selectedDay)
  const meaningOrder = course ? [course.native_language.id, ...course.helper_languages.map(language => language.id)] : []
  const delta = (value: number) => `${value > 0 ? '+' : ''}${value.toLocaleString(i18n.language)} ${t('insights.previous')}`
  const selectDay = (key: string) => {
    setSelectedDay(key)
    const date = fromKey(key)
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
  }
  const daySummary = (key: string) => t('desk.daySummary', {
    date: dateLabel(key, { dateStyle: 'full' }),
    learned: byDay.get(key)?.learned ?? 0,
    reviewed: byDay.get(key)?.reviewed ?? 0,
    practiced: byDay.get(key)?.practiced ?? 0,
  })
  const groups = [
    { mode: 'learn', title: t('stats.learned'), total: selectedStat?.learned ?? 0, words: activity.data?.learned_words ?? [], topics: activity.data?.learned_topics ?? [] },
    { mode: 'review', title: t('insights.reviewed'), total: selectedStat?.reviewed ?? 0, words: activity.data?.reviewed_words ?? [], topics: activity.data?.reviewed_topics ?? [] },
  ]
  const practiceModes = [...new Set(activity.data?.practice_modes ?? [])]
  const emptyDay = groups.every(group => group.total === 0 && group.words.length + group.topics.length === 0) && (selectedStat?.practiced ?? 0) === 0 && practiceModes.length === 0

  if (daily.isLoading || counts.isLoading) return <LoadingState label={t('common.loading')} />
  if (daily.isError || counts.isError) return <div role="alert" className="insights-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => { void daily.refetch(); void counts.refetch() }}>{t('insights.retry')}</button></div>

  return <div className="insights journal">
    <header className="insights-heading">
      <div><h1 className="desk-title">{t('insights.title')}</h1><p className="notebook-description">{t('insights.subtitle')}</p></div>
    </header>
    <section className="insights-overview" aria-label={t('insights.period')}>
      <div className="insights-toolbar"><span>{dateLabel(rows[0].day)} — {dateLabel(today)}</span><div className="insights-segments" role="group" aria-label={t('insights.period')}>{[7, 30, 90].map(n => <button key={n} aria-pressed={period === n} onClick={() => setPeriod(n)}>{t('insights.days', { n })}</button>)}</div></div>
      <div className="insights-metrics">
        <div><span>{t('stats.learned')}</span><strong>{learned.toLocaleString(i18n.language)}</strong><small>{delta(learned - sum('learned', period))}</small></div>
        <div><span>{t('insights.reviewed')}</span><strong>{reviewed.toLocaleString(i18n.language)}</strong><small>{delta(reviewed - sum('reviewed', period))}</small></div>
        <div><span>{t('desk.activeDays')}</span><strong>{activeDays}<em> / {period}</em></strong><small>{t('insights.activeHint')}</small></div>
      </div>
    </section>
    <p className="studio-note mb-5">{t('reliability.activityScope')}</p>
    <div className="insights-layout">
      <div className="insights-lower">
        <section className="insights-paper insights-calendar">
          <div className="insights-section-heading"><div><h2 className="journal-section-title">{t('insights.calendar')}</h2><p>{t('insights.calendarHint')}</p></div></div>
          <div className="insights-month-nav"><button className="journal-arrow" aria-label={t('insights.prevMonth')} onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}><NavigationIcon name="back"/></button><h3>{month.toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })}</h3><button className="journal-arrow journal-next" disabled={dayKey(first) >= today.slice(0, 7) + '-01'} aria-label={t('insights.nextMonth')} onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}><NavigationIcon name="back"/></button></div>
          <div className="insights-calendar-grid">{Array.from({ length: 7 }, (_, i) => <span className="insights-weekday" key={i}>{addDays(new Date(2024, 0, 1), i).toLocaleDateString(i18n.language, { weekday: 'short' })}</span>)}
            {cells.map((day, i) => {
              if (day === null) return <span key={`blank-${i}`}/>
              const key = dayKey(new Date(year, monthIndex, day))
              const stat = byDay.get(key)
              const amount = (stat?.learned ?? 0) + (stat?.reviewed ?? 0) + (stat?.practiced ?? 0)
              const intensity = amount === 0 ? 0 : amount < 5 ? 1 : amount < 15 ? 2 : amount < 30 ? 3 : 4
              return <button key={key} disabled={key > today} className={`intensity-${intensity} ${key === selectedDay ? 'is-selected' : ''}`} aria-pressed={key === selectedDay} aria-current={key === today ? 'date' : undefined} aria-label={daySummary(key)} onClick={() => selectDay(key)}>{day}</button>
            })}
          </div>
          <div className="insights-calendar-footer"><button onClick={() => selectDay(today)}>{t('desk.today')}</button><div aria-hidden="true"><span>{t('insights.less')}</span>{[0, 1, 2, 3, 4].map(n => <i key={n} className={`intensity-${n}`}/>)}<span>{t('insights.more')}</span></div></div>
        </section>
        <section className="insights-paper insights-day" aria-label={t('insights.dayDetail')} aria-busy={activity.isLoading}>
          <h2 className="journal-section-title">{t('insights.dayDetail')}</h2>
          <div className="insights-day-heading"><h3><time dateTime={selectedDay}>{dateLabel(selectedDay, { day: 'numeric', month: 'long', year: 'numeric' })}</time><small>{dateLabel(selectedDay, { weekday: 'long' })}</small></h3><div><button className="journal-arrow" aria-label={t('insights.prevDay')} onClick={() => selectDay(dayKey(addDays(fromKey(selectedDay), -1)))}><NavigationIcon name="back"/></button><button className="journal-arrow journal-next" disabled={selectedDay >= today} aria-label={t('insights.nextDay')} onClick={() => selectDay(dayKey(addDays(fromKey(selectedDay), 1)))}><NavigationIcon name="back"/></button></div></div>
          <div className="insights-day-totals"><span><strong>{selectedStat?.learned ?? 0}</strong> {t('stats.learned')}</span><span><strong>{selectedStat?.reviewed ?? 0}</strong> {t('insights.reviewed')}</span><span><strong>{selectedStat?.practiced ?? 0}</strong> {t('reliability.practiced')}</span></div>
          <div className="journal-day-content" aria-live="polite">
            {activity.isLoading ? <LoadingState label={t('common.loading')} /> : activity.isError ? <div role="alert" className="insights-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void activity.refetch()}>{t('insights.retry')}</button></div> : emptyDay ? <div className="insights-empty"><NavigationIcon name="notebooks"/><h3>{t('insights.restDay')}</h3><p>{t('insights.emptyDay')}</p></div> : <div className="insights-word-groups">
              {groups.map(group => <section key={group.mode}>
                <h4>{group.title}<span className="journal-count">{Math.max(group.total, group.words.length + group.topics.length)}</span></h4>
                {group.words.map(word => <button key={word.id} className="insights-word" onClick={() => setDetail(word)}><span className="journal-entry-kind">{t('insights.wordEntry')}</span><strong>{word.term}</strong><span>{orderMeanings(word, meaningOrder)[0] ?? ''}</span></button>)}
                {group.topics.map(topic => <button key={topic.id} className="insights-word journal-topic" onClick={() => setTopicDetail(topic)}><span className="journal-entry-kind">{t('insights.topicEntry')}</span><strong>{topic.title}</strong>{topic.level && <span>{topic.level}</span>}</button>)}
                {group.total > group.words.length + group.topics.length ? <p className="journal-history-note">{t('insights.unavailableEntries', { n: group.total - group.words.length - group.topics.length })}</p> : group.words.length + group.topics.length === 0 && <p className="insights-footnote">{t('insights.noEntries')}</p>}
              </section>)}
              {practiceModes.length > 0 && <section className="journal-practices"><h4>{t('reliability.practiced')}</h4><ul>{practiceModes.map(mode => <li key={mode}>{t(`studio.modes.${mode}`, { defaultValue: t('reliability.practiced') })}</li>)}</ul></section>}
              {practiceModes.length === 0 && (selectedStat?.practiced ?? 0) > 0 && <section className="journal-practices"><h4>{t('reliability.practiced')}</h4><p className="journal-history-note">{t('insights.unavailableEntries', { n: selectedStat?.practiced })}</p></section>}
            </div>}
          </div>
        </section>
      </div>
      <section className="insights-paper insights-chart">
        <div className="insights-section-heading"><div><h2 className="journal-section-title">{t('insights.rhythm')}</h2><p>{t('insights.chartHint')}</p></div></div>
        <div className="insights-legend"><span><i className="learned"/>{t('stats.learned')}</span><span><i className="reviewed"/>{t('insights.reviewed')}</span><span><i className="practiced"/>{t('reliability.practiced')}</span></div>
        <p className="insights-zero">{activeDays === 0 ? t('insights.noPeriod') : t('insights.recordedDays', { n: activeDays })}</p>
        <div className="insights-chart-frame"><div className="insights-chart-scale"><span>{max}</span><span>0</span></div>
        <div className="insights-chart-scroll"><div className="insights-bars" data-days={period} style={{ gridTemplateColumns: `repeat(${period}, minmax(0, 1fr))` }}>
          {rows.map((row, i) => <button key={row.day} className={`insights-bar-day ${selectedDay === row.day ? 'is-selected' : ''}`} aria-pressed={selectedDay === row.day} aria-label={daySummary(row.day)} title={daySummary(row.day)} onClick={() => selectDay(row.day)}>
            <span className="insights-bar-pair">{(['learned', 'reviewed', 'practiced'] as const).filter(field => row[field] > 0).map(field => <i key={field} className={field} style={{ height: `${row[field] / max * 100}%` }}/>)}</span>
            <span className="insights-bar-label">{period === 7 ? dateLabel(row.day, { weekday: 'short' }) : i % Math.ceil(period / 7) === 0 ? dateLabel(row.day) : '\u00a0'}</span>
          </button>)}
        </div></div></div>
        <p className="insights-footnote">{t('insights.countHint')}</p>
      </section>
      <section className="insights-progress insights-paper">
        <h2 className="journal-section-title">{t('insights.collection')}</h2>
        <p className="journal-scope">{t('insights.allTime')}</p>
        {counts.data && <JournalInventory counts={counts.data} title={t('nav.words')} to={`${base}/words`} link={t('insights.openWords')}/>}
        {topicCounts.isLoading ? <LoadingState label={t('common.loading')}/> : topicCounts.isError ? <div role="alert" className="journal-inventory-error"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void topicCounts.refetch()}>{t('insights.retry')}</button></div> : topicCounts.data && <JournalInventory counts={topicCounts.data} title={t('nav.topics')} to={`${base}/topics`} link={t('insights.openTopics')}/>}
        <div className="insights-streak"><strong>{streak.toLocaleString(i18n.language)}</strong><div><span>{t('stats.streak')}</span><small>{t('insights.streakHint')}</small></div></div>
      </section>
    </div>
    {detail && <Modal title={detail.term} onClose={() => setDetail(null)}><WordCardContent word={detail} orderedMeanings={orderMeanings(detail, meaningOrder)} revealed langCode={course?.target_language.code} meaningLangs={course ? [course.native_language, ...course.helper_languages] : []} targetLang={course?.target_language}/></Modal>}
    {topicDetail && <Modal title={topicDetail.title} onClose={() => setTopicDetail(null)}><TopicNotebookDetail topic={topicDetail} showCaption={false}/></Modal>}
  </div>
}
