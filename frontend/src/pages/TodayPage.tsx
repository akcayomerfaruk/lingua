import { Link, useParams } from 'react-router-dom'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { useDailyStats } from '../hooks/useStats'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { daySummary } from '../lib/daySummary'
import { localDayKey } from '../lib/localDayKey'
import { LoadingState } from '../components/LoadingBar'
import type { Language } from '../types'
import { ContextAgenda } from '../components/ContextAgenda'
import { DeskCup, DeskPencil } from '../components/DeskDecor'
import { NavigationIcon } from '../components/NavigationIcon'
import { QuickAddPanel, type QuickAddKind } from '../components/QuickAddPanel'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-ext-600.css'
import { ErrorNotice } from '../components/ErrorNotice'

export function TodayPage() {
  const { t } = useTranslation()
  const { courseSlug: slug } = useParams()
  const query = useLanguages()
  const course = findCourseBySlug(query.data ?? [], slug)
  if (course)
    return (
      <div className="notebook-spread today-page">
        <DeskCourse key={course.id} course={course} />
      </div>
    )
  return (
    <div className="notebook-spread today-page">
      <TodayHeading />
      {query.isLoading ? (
        <LoadingState label={t('common.loading')} />
      ) : query.isError ? (
        <ErrorNotice>{t('desk.loadError')}</ErrorNotice>
      ) : (
        <section className="notebook-page desk-welcome">
          <span className="notebook-bookmark" aria-hidden="true" />
          <h2>{t('desk.first')}</h2>
          <p>{t('desk.firstHint')}</p>
          <Link className="btn-primary" to="/languages">
            {t('desk.notebooks')}
            <NavigationIcon name="forward" />
          </Link>
        </section>
      )}
    </div>
  )
}

function TodayHeading() {
  const { t, i18n } = useTranslation()
  const today = new Date()
  return (
    <header className="spread-heading today-heading">
      <div>
        <time className="today-date" dateTime={localDayKey(today)}>
          {today.toLocaleDateString(i18n.language, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </time>
        <h1 className="desk-title">{t('desk.title')}</h1>
      </div>
    </header>
  )
}

function DeskCourse({ course }: { course: Language }) {
  const { t, i18n } = useTranslation()
  const stats = useDailyStats(course.id)
  const [adding, setAdding] = useState<QuickAddKind | null>(null)
  const base = `/languages/${courseSlug(course)}`
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() - 6)
  const week =
    stats.data?.filter(
      (d) => new Date(`${d.day}T00:00:00`) >= since && new Date(`${d.day}T00:00:00`) <= new Date(),
    ) ?? []
  const learned = week.reduce((n, d) => n + d.learned, 0)
  const reviewed = week.reduce((n, d) => n + d.reviewed, 0)
  const busiest = Math.max(1, ...week.map((d) => d.learned + d.reviewed + d.practiced))
  const activeDays = week.filter((d) => d.learned + d.reviewed + d.practiced > 0).length
  return (
    <div className="today-desk">
      <TodayHeading />
      <DeskCup />
      <div className="today-work">
        <ContextAgenda course={course} base={base} />
      </div>
      <div className="today-tools">
        <div className="desk-quick">
          <button type="button" className="today-note" onClick={() => setAdding('word')}>
            <NavigationIcon name="plus" />
            <span>{t('words.add')}</span>
          </button>
          <button type="button" className="today-note" onClick={() => setAdding('topic')}>
            <NavigationIcon name="plus" />
            <span>{t('topics.add')}</span>
          </button>
        </div>
        <section className="today-week" aria-labelledby="today-week">
          <div className="today-week-heading">
            <h2 id="today-week">{t('desk.week')}</h2>
            <Link className="today-week-link" to={`${base}/stats`} aria-label={t('desk.journal')}>
              <NavigationIcon name="forward" />
            </Link>
          </div>
          {stats.data && (
            <div className="today-week-strip" aria-label={t('usability.weekHint')}>
              {Array.from({ length: 7 }, (_, i) => {
                const date = new Date(since)
                date.setDate(date.getDate() + i)
                const row = week.find(
                  (d) => new Date(`${d.day}T00:00:00`).getTime() === date.getTime(),
                )
                const amount = row ? row.learned + row.reviewed + row.practiced : 0
                const iso = localDayKey(date)
                return (
                  <div key={iso} className={i === 6 ? 'is-today' : undefined}>
                    <span
                      className="today-week-column"
                      role="img"
                      aria-label={daySummary(t, date.toLocaleDateString(i18n.language), row)}
                    >
                      {amount > 0 && <i style={{ height: `${(amount / busiest) * 100}%` }} />}
                    </span>
                    <time dateTime={iso} aria-current={i === 6 ? 'date' : undefined}>
                      {date.toLocaleDateString(i18n.language, { weekday: 'short' })}
                    </time>
                  </div>
                )
              })}
            </div>
          )}
          {stats.data &&
            (activeDays > 0 ? (
              <ul className="today-week-numbers">
                <li>
                  <strong>{learned}</strong> {t('stats.learned')}
                </li>
                <li>
                  <strong>{reviewed}</strong> {t('desk.reviews')}
                </li>
                <li>
                  <strong>{activeDays}</strong> {t('desk.activeDays')}
                </li>
              </ul>
            ) : (
              <p className="today-week-empty">{t('desk.emptyWeek')}</p>
            ))}
          {stats.isError && (
            <ErrorNotice onRetry={() => void stats.refetch()}>{t('desk.loadError')}</ErrorNotice>
          )}
        </section>
        <DeskPencil />
      </div>
      {adding && <QuickAddPanel kind={adding} course={course} onClose={() => setAdding(null)} />}
    </div>
  )
}
