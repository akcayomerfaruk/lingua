import { useEffect, useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { learningPathApi, type AgendaGroup, type AgendaPage } from '../api/learningPath'
import { Modal } from './Modal'


export function ContextAgenda({courseId, base}: {courseId: number; base: string}) {
  const {t} = useTranslation()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
  return <div className="today-agenda-groups">
    {(['review', 'learning'] as const).map(kind => <section key={kind} aria-labelledby={`today-${kind}`}>
      <h2 id={`today-${kind}`} className="today-agenda-heading">{t(kind === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</h2>
      <div className="today-agenda">{([`word_${kind}`, `topic_${kind}`] as AgendaGroup[]).map(group => <AgendaSection key={`${courseId}-${group}-${day}`} courseId={courseId} base={base} group={group} day={day}/>)}</div>
    </section>)}
  </div>
}

function AgendaSection({courseId, base, group, day}: {courseId: number; base: string; group: AgendaGroup; day: string}) {
  const {t} = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const query = useQuery({queryKey:['languages', courseId, 'agenda', group, day, 1], queryFn:() => learningPathApi.agenda(courseId, group, day, 1)})
  const total = query.data?.total ?? 0
  const review = group.endsWith('_review')
  const headingId = `today-${group}`
  return <section className={`studio-paper today-agenda-section ${review ? 'is-review' : 'is-learning'}`} aria-labelledby={headingId}>
    <header><h3 id={headingId}>{t(`todayAgenda.${group}`)}</h3><span className="today-agenda-count" aria-label={t('todayAgenda.count', {count:total})}>{query.isPending || query.isError ? '—' : total}</span></header>
    {query.isPending ? <p role="status" className="today-agenda-empty">{t('common.loading')}</p> : query.isError ? <div role="alert" className="today-agenda-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void query.refetch()}>{t('insights.retry')}</button></div> : total === 0 ? <p className="today-agenda-empty">{t(`todayAgenda.empty_${group}`)}</p> : <>
      <div className="today-card-stack">
        {total > 2 && <span className="today-deck-back is-third" aria-hidden="true"/>}
        {total > 1 && <span className="today-deck-back is-second" aria-hidden="true"/>}
        {query.data?.items[0] && <AgendaCard item={query.data.items[0]} base={base} group={group} day={day}/>}
      </div>
      {total > 1 && <footer className="today-agenda-footer"><button className="btn-secondary" onClick={() => setExpanded(true)}>{t('todayAgenda.showAll')}</button></footer>}
      {expanded && <Modal cards maxWidth="max-w-none" title={t(`todayAgenda.${group}`)} onClose={() => setExpanded(false)}><OpenDeck courseId={courseId} base={base} group={group} day={day}/></Modal>}
    </>}
  </section>
}

function AgendaCard({item, base, group, day}: {item: AgendaPage['items'][number]; base: string; group: AgendaGroup; day: string}) {
  const {t, i18n} = useTranslation()
  const word = group.startsWith('word_')
  return <Link className="today-entry-card" to={`${base}/study/${word ? 'vocabulary' : 'topics'}?mode=${group.endsWith('_review') ? 'review' : 'learn'}&${word ? 'word' : 'topic'}=${item.id}`}>
    <div><strong>{item.title}</strong>{item.detail && <p>{item.detail}</p>}<div className="today-entry-meta">{item.level && <span>{item.level}</span>}{item.next_review && <time dateTime={item.next_review}>{t(item.next_review < day ? 'todayAgenda.overdue' : 'todayAgenda.dueToday', {date:new Date(`${item.next_review}T12:00:00`).toLocaleDateString(i18n.language,{day:'numeric',month:'short'})})}</time>}</div></div><span className="today-entry-action">{t(group.endsWith('_review') ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</span>
  </Link>
}

function OpenDeck({courseId, base, group, day}: {courseId: number; base: string; group: AgendaGroup; day: string}) {
  const {t} = useTranslation()
  const [page, setPage] = useState(1)
  const [viewport, setViewport] = useState(() => ({width:window.innerWidth, height:window.innerHeight}))
  useEffect(() => {
    const resize = () => {setViewport({width:window.innerWidth, height:window.innerHeight}); setPage(1)}
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const columns = viewport.width >= 1100 ? 4 : viewport.width >= 760 ? 3 : viewport.width >= 480 ? 2 : 1
  const cardHeight = Math.max(112, Math.min(170, Math.floor((viewport.height - 180) / 3)))
  const rows = Math.max(1, Math.min(3, Math.floor((viewport.height - 156) / (cardHeight + 16))))
  const pageSize = columns * rows
  const query = useQuery({queryKey:['languages', courseId, 'agenda', group, day, page, pageSize], queryFn:() => learningPathApi.agenda(courseId, group, day, page, pageSize)})
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / pageSize))
  if (query.data && page > pages) setPage(pages)
  return <div className="today-deck-body" style={{'--deck-columns':columns, '--deck-card-height':`${cardHeight}px`} as CSSProperties}>
    {query.isPending ? <p role="status" className="today-agenda-empty">{t('common.loading')}</p> : query.isError ? <div role="alert" className="today-agenda-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void query.refetch()}>{t('insights.retry')}</button></div> : <div className="today-deck-grid">{query.data?.items.map(item => <AgendaCard key={item.id} item={item} base={base} group={group} day={day}/>)}</div>}
    {pages > 1 && <nav className="today-deck-pagination" aria-label={t(`todayAgenda.${group}`)}><button className="today-deck-control" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label={t('words.previousPage')}>‹</button><span>{page} / {pages}</span><button className="today-deck-control" disabled={page >= pages || query.isPending} onClick={() => setPage(page + 1)} aria-label={t('words.nextPage')}>›</button></nav>}
  </div>
}
