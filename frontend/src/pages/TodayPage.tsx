import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { useDailyStats } from '../hooks/useStats'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { LoadingState } from '../components/LoadingBar'
import type { Language } from '../types'
import { ContextAgenda } from '../components/ContextAgenda'
import { NavigationIcon } from '../components/NavigationIcon'


export function TodayPage() {
  const { t, i18n } = useTranslation()
  const { courseSlug: slug } = useParams()
  const query = useLanguages()
  const course = findCourseBySlug(query.data ?? [], slug)
  return <div className="today-page">
    <header><p className="notebook-eyebrow">{new Date().toLocaleDateString(i18n.language,{weekday:'long',day:'numeric',month:'long'})}</p><h1 className="desk-title">{t('desk.title')}</h1><p className="notebook-description">{t('desk.intro')}</p></header>
    {query.isLoading ? <LoadingState label={t('common.loading')}/> : query.isError ? <p role="alert">{t('desk.loadError')}</p> : course ? <DeskCourse key={course.id} course={course}/> : <section className="notebook-page desk-welcome"><span className="notebook-bookmark" aria-hidden="true"/><h2>{t('desk.first')}</h2><p>{t('desk.firstHint')}</p><Link className="btn-primary" to="/languages">{t('desk.notebooks')} →</Link></section>}
  </div>
}

function DeskCourse({course}:{course:Language}) {
  const { t, i18n } = useTranslation()
  const stats = useDailyStats(course.id)
  const base = `/languages/${courseSlug(course)}`
  const since = new Date(); since.setHours(0,0,0,0); since.setDate(since.getDate()-6)
  const week = stats.data?.filter(d=>new Date(`${d.day}T00:00:00`)>=since && new Date(`${d.day}T00:00:00`)<=new Date()) ?? []
  const learned = week.reduce((n,d)=>n+d.learned,0)
  const reviewed = week.reduce((n,d)=>n+d.reviewed,0)
  const activeDays = week.filter(d=>d.learned+d.reviewed+d.practiced>0).length
  return <>
    <section className="desk-quick"><Link to={`${base}/words?add=1`}><span className="desk-add-icon"><NavigationIcon name="plus"/></span><div><h2>{t('words.add')}</h2><p>{t('desk.capture')}</p></div></Link><Link to={`${base}/topics?add=1`}><span className="desk-add-icon"><NavigationIcon name="plus"/></span><div><h2>{t('topics.add')}</h2><p>{t('desk.topicHint')}</p></div></Link></section>
    <ContextAgenda courseId={course.id} base={base}/>
    <section className="today-week"><div className="today-week-heading"><h2 className="today-section-heading">{t('desk.week')}</h2><Link className="today-show-all desk-journal-button" to={`${base}/stats`}>{t('desk.journal')}</Link></div>
      <div className="desk-week"><div><strong>{stats.data ? learned : '—'}</strong><span>{t('stats.learned')}</span></div><div><strong>{stats.data ? reviewed : '—'}</strong><span>{t('desk.reviews')}</span></div><div><strong>{stats.data ? activeDays : '—'}</strong><span>{t('desk.activeDays')}</span></div></div>
      {stats.data && activeDays === 0 && <p className="today-week-empty">{t('desk.emptyWeek')}</p>}
      {stats.data && <div className="today-week-strip" aria-label={t('usability.weekHint')}>{Array.from({length:7}, (_,i) => {
        const date = new Date(since); date.setDate(date.getDate()+i)
        const row = week.find(d => new Date(`${d.day}T00:00:00`).getTime() === date.getTime())
        const active = (row?.learned ?? 0)+(row?.reviewed ?? 0)+(row?.practiced ?? 0)>0
        const iso = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
        return <div key={iso} className={i === 6 ? 'is-today' : undefined}><time dateTime={iso} aria-current={i === 6 ? 'date' : undefined}>{date.toLocaleDateString(i18n.language,{weekday:'short'})}</time><strong className={active ? 'is-active' : ''} aria-label={t('desk.daySummary',{date:date.toLocaleDateString(i18n.language),learned:row?.learned ?? 0,reviewed:row?.reviewed ?? 0,practiced:row?.practiced ?? 0})}>{active ? '✓' : '·'}</strong></div>
      })}</div>}
      {stats.isError && <div role="alert"><p>{t('desk.loadError')}</p><button className="today-show-all" onClick={() => void stats.refetch()}>{t('insights.retry')}</button></div>}
    </section>
  </>
}
