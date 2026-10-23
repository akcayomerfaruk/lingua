import { useTopicCounts } from '../hooks/useTopics'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LoadingState } from '../components/LoadingBar'
import { Modal } from '../components/Modal'
import { WordCardContent } from '../components/WordCardContent'
import { orderMeanings } from '../lib/orderMeanings'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useDailyActivity, useDailyStats } from '../hooks/useStats'
import { useWordCounts } from '../hooks/useWords'
import { courseSlug } from '../lib/courseSlug'
import type { Word } from '../types'

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function addDays(d: Date, n: number): Date {
  const result = new Date(d)
  result.setDate(result.getDate() + n)
  return result
}
const fromKey = (key: string) => new Date(`${key}T00:00:00`)

export function StatsPage() {
  const { t, i18n } = useTranslation()
  const languageId = useLanguageId()
  const course = useCurrentCourse()
  const daily = useDailyStats(languageId)
  const counts = useWordCounts(languageId)
  const topicCounts = useTopicCounts(languageId)
  const topicProgress = topicCounts.data?.total ? Math.round(topicCounts.data.learned / topicCounts.data.total * 100) : 0
  const today = dayKey(new Date())
  const [period, setPeriod] = useState(7)
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDay, setSelectedDay] = useState(today)
  const [detail, setDetail] = useState<Word | null>(null)
  const dayPanel = useRef<HTMLElement>(null)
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
  const total = counts.data?.total ?? 0
  const mastered = counts.data?.learned ?? 0
  const progress = total ? Math.round(mastered / total * 100) : 0
  const max = Math.max(1, ...rows.flatMap(row => [row.learned, row.reviewed]))
  const base = course ? `/languages/${courseSlug(course)}` : '/languages'
  const year = month.getFullYear(), monthIndex = month.getMonth()
  const first = new Date(year, monthIndex, 1)
  const cells = [...Array((first.getDay() + 6) % 7).fill(null), ...Array.from({ length: new Date(year, monthIndex + 1, 0).getDate() }, (_, i) => i + 1)]
  const selectedStat = byDay.get(selectedDay)
  const meaningOrder = course ? [course.native_language.id, ...course.helper_languages.map(language => language.id)] : []
  const delta = (value: number) => `${value > 0 ? '+' : ''}${value.toLocaleString(i18n.language)} ${t('insights.previous')}`

  if (daily.isLoading || counts.isLoading) return <LoadingState label={t('common.loading')} />
  if (daily.isError || counts.isError) return <div role="alert" className="insights-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => { void daily.refetch(); void counts.refetch() }}>{t('insights.retry')}</button></div>

  return <div className="insights">
    <header className="insights-heading">
      <div><p className="notebook-eyebrow">{t('desk.journal')}</p><h1 className="desk-title">{t('insights.title')}</h1><p className="notebook-description">{t('insights.subtitle')}</p></div>
      <Link to={`${base}/study`} className="btn-secondary">{t('insights.continue')}</Link>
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
      <section className="insights-paper insights-chart">
        <div className="insights-section-heading"><div><h2>{t('insights.rhythm')}</h2><p>{t('insights.chartHint')}</p></div><div className="insights-legend"><span><i className="learned"/>{t('stats.learned')}</span><span><i className="reviewed"/>{t('insights.reviewed')}</span></div></div>
        {activeDays === 0 && <p className="insights-zero">{t('insights.noPeriod')}</p>}
        <div className="insights-chart-frame"><div className="insights-chart-scale"><span>{max}</span><span>0</span></div>
        <div className="insights-chart-scroll"><div className="insights-bars" style={{ minWidth: period > 30 ? 720 : undefined }}>
          {rows.map((row, i) => <button key={row.day} className={`insights-bar-day ${selectedDay === row.day ? 'is-selected' : ''}`} aria-pressed={selectedDay === row.day} aria-label={`${dateLabel(row.day, { dateStyle: 'full' })}: ${row.learned} ${t('stats.learned')}, ${row.reviewed} ${t('insights.reviewed')}`} title={`${dateLabel(row.day)} · ${row.learned} / ${row.reviewed}`} onClick={() => { setSelectedDay(row.day); setMonth(new Date(fromKey(row.day).getFullYear(), fromKey(row.day).getMonth(), 1)); dayPanel.current?.scrollIntoView({ block: 'nearest' }) }}>
            <span className="insights-bar-pair"><i className="learned" style={{ height: `${row.learned / max * 100}%` }}/><i className="reviewed" style={{ height: `${row.reviewed / max * 100}%` }}/></span>
            <span className="insights-bar-label">{period === 7 ? dateLabel(row.day, { weekday: 'short' }) : i % Math.ceil(period / 7) === 0 ? dateLabel(row.day) : '\u00a0'}</span>
          </button>)}
        </div></div></div>
        <p className="insights-footnote">{t('insights.countHint')}</p>
      </section>
      <section className="insights-progress">
        <p className="notebook-eyebrow">{t('insights.vocabulary')}</p>
        <div className="insights-progress-number"><strong>{progress}<span>%</span></strong><p>{t('insights.progressHint', { learned: mastered, total })}</p></div>
        <div className="insights-progress-track" role="progressbar" aria-label={t('stats.learned')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }}/></div>
        <dl>{(['learned', 'reviewing', 'learning', 'new'] as const).map(status => <div key={status}><dt>{t(`learning.${status}`)}</dt><dd>{counts.data?.[status] ?? 0}</dd></div>)}</dl>
        <div className="col-span-full mt-5 border-t border-slate-200 pt-5">
          <p className="notebook-eyebrow">{t('nav.topics')}</p>
          {topicCounts.isError ? <button className="btn-secondary" onClick={() => void topicCounts.refetch()}>{t('insights.retry')}</button> : <>
            <div className="insights-progress-number"><strong>{topicProgress}<span>%</span></strong><p>{t('reliability.topicProgressHint', {learned:topicCounts.data?.learned ?? 0,total:topicCounts.data?.total ?? 0})}</p></div>
            <div className="insights-progress-track" role="progressbar" aria-label={t('nav.topics')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={topicProgress}><span style={{width:`${topicProgress}%`}}/></div>
            <dl>{(['learned','reviewing','learning','new'] as const).map(status => <div key={status}><dt>{t(`learning.${status}`)}</dt><dd>{topicCounts.data?.[status] ?? 0}</dd></div>)}</dl>
          </>}
        </div>
        <div className="insights-streak"><strong>{streak}</strong><div><span>{t('stats.streak')}</span><small>{t('insights.streakHint')}</small></div></div>
        <Link className="insights-text-link" to={`${base}/words`}>{t('insights.openWords')} <span aria-hidden="true">↗</span></Link>
      </section>
      <div className="insights-lower">
        <section className="insights-paper insights-calendar">
          <div className="insights-section-heading"><div><h2>{t('insights.calendar')}</h2><p>{t('insights.calendarHint')}</p></div></div>
          <div className="insights-month-nav"><button className="btn-icon" aria-label={t('insights.prevMonth')} onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}>‹</button><h3>{month.toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })}</h3><button className="btn-icon" disabled={dayKey(first) >= today.slice(0, 7) + '-01'} aria-label={t('insights.nextMonth')} onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}>›</button></div>
          <div className="insights-calendar-grid">{Array.from({ length: 7 }, (_, i) => <span className="insights-weekday" key={i}>{addDays(new Date(2024, 0, 1), i).toLocaleDateString(i18n.language, { weekday: 'short' })}</span>)}
            {cells.map((day, i) => {
              if (day === null) return <span key={`blank-${i}`}/>
              const key = dayKey(new Date(year, monthIndex, day))
              const stat = byDay.get(key)
              const amount = (stat?.learned ?? 0) + (stat?.reviewed ?? 0) + (stat?.practiced ?? 0)
              const intensity = amount === 0 ? 0 : amount < 5 ? 1 : amount < 15 ? 2 : amount < 30 ? 3 : 4
              return <button key={key} disabled={key > today} className={`intensity-${intensity} ${key === selectedDay ? 'is-selected' : ''}`} aria-pressed={key === selectedDay} aria-current={key === today ? 'date' : undefined} aria-label={`${dateLabel(key, { dateStyle: 'full' })}: ${stat?.learned ?? 0} ${t('stats.learned')}, ${stat?.reviewed ?? 0} ${t('insights.reviewed')}`} onClick={() => setSelectedDay(key)}>{day}</button>
            })}
          </div>
          <div className="insights-calendar-footer"><button onClick={() => { setSelectedDay(today); setMonth(new Date(fromKey(today).getFullYear(), fromKey(today).getMonth(), 1)) }}>{t('desk.today')}</button><div aria-hidden="true"><span>{t('insights.less')}</span>{[0, 1, 2, 3, 4].map(n => <i key={n} className={`intensity-${n}`}/>)}<span>{t('insights.more')}</span></div></div>
        </section>
        <section ref={dayPanel} className="insights-paper insights-day" aria-label={t('insights.dayDetail')}>
          <p className="notebook-eyebrow">{t('insights.dayDetail')}</p>
          <div className="insights-day-heading"><h2>{dateLabel(selectedDay, { day: 'numeric', month: 'long' })}<small>{dateLabel(selectedDay, { weekday: 'long', year: 'numeric' })}</small></h2><div><button className="btn-icon" aria-label={t('insights.prevDay')} onClick={() => setSelectedDay(dayKey(addDays(fromKey(selectedDay), -1)))}>‹</button><button className="btn-icon" disabled={selectedDay >= today} aria-label={t('insights.nextDay')} onClick={() => setSelectedDay(dayKey(addDays(fromKey(selectedDay), 1)))}>›</button></div></div>
          {activity.data && <div className="studio-note"><p>{t('nav.topics')}: {[...activity.data.learned_topics, ...activity.data.reviewed_topics].map(topic => topic.title).join(', ') || '—'}</p><p>{t('reliability.practiced')}: {activity.data.practice_modes.map(mode => t(`studio.modes.${mode}`)).join(', ') || '—'}</p></div>}
          <div className="insights-day-totals"><span><strong>{selectedStat?.learned ?? 0}</strong> {t('stats.learned')}</span><span><strong>{selectedStat?.reviewed ?? 0}</strong> {t('insights.reviewed')}</span></div>
          {activity.isLoading ? <LoadingState label={t('common.loading')} /> : activity.isError ? <div role="alert" className="insights-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void activity.refetch()}>{t('insights.retry')}</button></div> : !activity.data?.learned_words.length && !activity.data?.reviewed_words.length && !activity.data?.learned_topics.length && !activity.data?.reviewed_topics.length && !activity.data?.practice_modes.length ? <div className="insights-empty"><h3>{t('insights.restDay')}</h3><p>{t('insights.emptyDay')}</p><Link className="insights-text-link" to={`${base}/study`}>{t('insights.continue')} ↗</Link></div> : <div className="insights-word-groups">{[{ title: t('stats.learnedToday'), words: activity.data?.learned_words ?? [] }, { title: t('stats.reviewedToday'), words: activity.data?.reviewed_words ?? [] }].map(group => <section key={group.title}><h3>{group.title}<span>{group.words.length}</span></h3>{group.words.length ? group.words.map(word => <button key={word.id} className="insights-word" onClick={() => setDetail(word)}><strong>{word.term}</strong><span>{orderMeanings(word, meaningOrder)[0] ?? '—'}</span></button>) : <p className="insights-footnote">{t('insights.noWords')}</p>}</section>)}</div>}
        </section>
      </div>
    </div>
    {detail && <Modal title={detail.term} onClose={() => setDetail(null)}><WordCardContent word={detail} orderedMeanings={orderMeanings(detail, meaningOrder)} revealed langCode={course?.target_language.code} meaningLangs={course ? [course.native_language, ...course.helper_languages] : []} targetLang={course?.target_language}/></Modal>}
  </div>
}
