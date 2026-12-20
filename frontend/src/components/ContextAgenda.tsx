import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { learningPathApi, type AgendaGroup, type AgendaPage } from '../api/learningPath'
import { localDayKey } from '../lib/localDayKey'
import { NavigationIcon } from './NavigationIcon'


export function ContextAgenda({courseId, base}: {courseId: number; base: string}) {
  const {t} = useTranslation()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const day = localDayKey(now)
  return <div className="today-agenda-groups">
    {(['review', 'learning'] as const).map(kind => <section key={kind} className={`today-agenda-group is-${kind}`} aria-labelledby={`today-${kind}`}>
      <h2 id={`today-${kind}`} className="notebook-section-title">{t(kind === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</h2>
      <div className="today-agenda">{([`word_${kind}`, `topic_${kind}`] as AgendaGroup[]).map(group => <AgendaSection key={`${courseId}-${group}-${day}`} courseId={courseId} base={base} group={group} day={day}/>)}</div>
    </section>)}
  </div>
}

function AgendaSection({courseId, base, group, day}: {courseId: number; base: string; group: AgendaGroup; day: string}) {
  const {t} = useTranslation()
  const query = useQuery({queryKey:['languages', courseId, 'agenda', group, day, 1, 1], queryFn:() => learningPathApi.agenda(courseId, group, day, 1, 1)})
  const total = query.data?.total ?? 0
  const preview = query.data?.items[0]
  const headingId = `today-${group}`
  const review = group.endsWith('_review')
  const studyUrl = `${base}/study/${group.startsWith('word_') ? 'vocabulary' : 'topics'}?mode=${review ? 'review' : 'learn'}`
  return <section className={`today-agenda-section ${review ? 'is-review' : 'is-learning'} ${query.isSuccess && total === 0 ? 'is-empty' : ''}`} aria-labelledby={headingId}>
    <header><div className="today-agenda-label"><h3 id={headingId}>{t(`todayAgenda.${group}`)}</h3><span className="today-agenda-count" aria-label={t('todayAgenda.count', {count:total})}>{query.isPending || query.isError ? '—' : total}</span></div>
      {query.isSuccess && <Link className="today-show-all" to={review ? studyUrl : `${studyUrl}&filter=due`} state={{from:'today'}}>{t('todayAgenda.showAll')}</Link>}
    </header>
    {query.isPending ? <div role="status" className="today-agenda-loading">{t('common.loading')}</div> : query.isError ? <div role="alert" className="today-agenda-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void query.refetch()}>{t('insights.retry')}</button></div> : total === 0 ? <p className="today-agenda-empty">{t(`todayAgenda.empty_${group}`)}</p> : <>
      {preview && <div className="deck" data-stack={Math.min(2, total - 1)}>
        <AgendaCard item={preview} base={base} group={group}/>
      </div>}
    </>}
  </section>
}

function AgendaCard({item, base, group}: {item: AgendaPage['items'][number]; base: string; group: AgendaGroup}) {
  const {t} = useTranslation()
  const isWord = group.startsWith('word_')
  const isReview = group.endsWith('_review')
  const action = t(isReview ? 'todayAgenda.repeat' : 'todayAgenda.learn')
  const to = `${base}/study/${isWord ? 'vocabulary' : 'topics'}?mode=${isReview ? 'review' : 'learn'}&${isWord ? 'word' : 'topic'}=${item.id}`
  const className = `today-entry-card ${isWord ? 'is-word' : 'is-topic'} ${isReview ? 'is-review-card' : 'is-learning-card'}`
  const copy = <>
    {item.level && <span className="notebook-entry-chip today-entry-level">{item.level}</span>}
    <div className="today-entry-copy"><strong>{item.title}</strong>{item.detail && <p>{item.detail}</p>}</div>
  </>
  return <article className={className}>
    {copy}
    <div className="today-entry-bottom"><Link className="today-entry-action" aria-label={`${action}: ${item.title}`} to={to} state={{from:'today'}}>{action}<NavigationIcon name="forward"/></Link></div>
  </article>
}
