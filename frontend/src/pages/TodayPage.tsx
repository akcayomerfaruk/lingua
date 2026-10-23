import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { useDailyStats } from '../hooks/useStats'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { getSelectedCourseSlug } from '../lib/selectedLanguage'
import { LoadingState } from '../components/LoadingBar'
import type { Language } from '../types'
import { ContextAgenda } from '../components/ContextAgenda'


export function TodayPage() {
  const { t, i18n } = useTranslation()
  const { courseSlug: slug } = useParams()
  const query = useLanguages()
  const course = findCourseBySlug(query.data ?? [], slug || getSelectedCourseSlug() || '') ?? query.data?.[0]
  return <div className="space-y-8">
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
  return <>
    <ContextAgenda courseId={course.id} base={base}/>
    <section className="desk-quick"><Link to={`${base}/words?add=1`}><span className="desk-add-icon" aria-hidden="true">＋</span><div><h2>{t('words.add')}</h2><p>{t('desk.capture')}</p></div></Link><Link to={`${base}/topics?add=1`}><span className="desk-add-icon" aria-hidden="true">＋</span><div><h2>{t('topics.add')}</h2><p>{t('desk.topicHint')}</p></div></Link></section>
    <section><div className="flex items-center justify-between gap-3"><h2 className="text-2xl">{t('desk.week')}</h2><Link className="btn-secondary desk-journal-button" to={`${base}/stats`}>{t('desk.journal')} →</Link></div><div className="desk-week">
      <div><strong>{stats.data ? week.reduce((n,d)=>n+d.learned,0) : '—'}</strong><span>{t('stats.learned')}</span></div><div><strong>{stats.data ? week.reduce((n,d)=>n+d.reviewed,0) : '—'}</strong><span>{t('desk.reviews')}</span></div><div><strong>{stats.data ? week.filter(d=>d.learned+d.reviewed+d.practiced>0).length : '—'}</strong><span>{t('desk.activeDays')}</span></div>
    </div>{stats.data && <div className="today-week-strip" aria-label={t('usability.weekHint')}>{Array.from({length:7}, (_,i) => {const date = new Date(since); date.setDate(date.getDate()+i); const row = week.find(d => new Date(`${d.day}T00:00:00`).getTime() === date.getTime()); const active = (row?.learned ?? 0)+(row?.reviewed ?? 0)+(row?.practiced ?? 0)>0; return <div key={i}><span>{date.toLocaleDateString(i18n.language,{weekday:'short'})}</span><strong className={active ? 'is-active' : ''} aria-label={`${date.toLocaleDateString(i18n.language)}: ${row?.learned ?? 0} ${t('stats.learned')}, ${row?.reviewed ?? 0} ${t('insights.reviewed')}`}>{active ? '✓' : '—'}</strong></div>})}</div>}{stats.isError && <p role="alert">{t('desk.loadError')}</p>}</section>
  </>
}
