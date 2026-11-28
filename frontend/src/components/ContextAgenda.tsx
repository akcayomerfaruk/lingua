import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { learningPathApi, type AgendaGroup, type AgendaPage } from '../api/learningPath'
import { Modal } from './Modal'
import { NavigationIcon } from './NavigationIcon'

const deckPageSize = 20
const agendaKey = (id: number, group: AgendaGroup, day: string, page: number, size: number) => ['languages', id, 'agenda', group, day, page, size]

export function ContextAgenda({courseId, base}: {courseId: number; base: string}) {
  const {t} = useTranslation()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
  return <div className="today-agenda-groups">
    {(['review', 'learning'] as const).map(kind => <section key={kind} className={`today-agenda-group is-${kind}`} aria-labelledby={`today-${kind}`}>
      <h2 id={`today-${kind}`} className="today-section-heading today-agenda-heading">{t(kind === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</h2>
      <div className="today-agenda">{([`word_${kind}`, `topic_${kind}`] as AgendaGroup[]).map(group => <AgendaSection key={`${courseId}-${group}-${day}`} courseId={courseId} base={base} group={group} day={day}/>)}</div>
    </section>)}
  </div>
}

function AgendaSection({courseId, base, group, day}: {courseId: number; base: string; group: AgendaGroup; day: string}) {
  const {t} = useTranslation()
  const cache = useQueryClient()
  const [expanded, setExpanded] = useState(false)
  const query = useQuery({queryKey:agendaKey(courseId, group, day, 1, 1), queryFn:() => learningPathApi.agenda(courseId, group, day, 1, 1)})
  const total = query.data?.total ?? 0
  const headingId = `today-${group}`
  const prepareDeck = () => void cache.prefetchQuery({queryKey:agendaKey(courseId, group, day, 1, deckPageSize), queryFn:() => learningPathApi.agenda(courseId, group, day, 1, deckPageSize), staleTime:30000})
  return <section className={`today-agenda-section ${group.endsWith('_review') ? 'is-review' : 'is-learning'} ${query.isSuccess && total === 0 ? 'is-empty' : ''} ${expanded ? 'is-open' : ''}`} aria-labelledby={headingId}>
    <header><div className="today-agenda-label"><h3 id={headingId}>{t(`todayAgenda.${group}`)}</h3><span className="today-agenda-count" aria-label={t('todayAgenda.count', {count:total})}>{query.isPending || query.isError ? '—' : total}</span></div>
      {total > 1 && <button className="today-show-all" onPointerEnter={prepareDeck} onFocus={prepareDeck} onClick={() => setExpanded(true)} aria-haspopup="dialog">{t('todayAgenda.showAll')}</button>}
    </header>
    {query.isPending ? <div role="status" className="today-agenda-loading">{t('common.loading')}</div> : query.isError ? <div role="alert" className="today-agenda-empty"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void query.refetch()}>{t('insights.retry')}</button></div> : total === 0 ? <p className="today-agenda-empty">{t(`todayAgenda.empty_${group}`)}</p> : <>
      <div className="today-card-stack">
        {total > 2 && <span className="today-deck-back is-third" aria-hidden="true"/>}
        {total > 1 && <span className="today-deck-back is-second" aria-hidden="true"/>}
        {query.data?.items[0] && <AgendaCard item={query.data.items[0]} base={base} group={group}/>}
      </div>
      {expanded && query.data && <OpenDeck courseId={courseId} base={base} group={group} day={day} preview={query.data} onClose={() => setExpanded(false)}/>}
    </>}
  </section>
}

function AgendaCard({item, base, group}: {item: AgendaPage['items'][number]; base: string; group: AgendaGroup}) {
  const {t} = useTranslation()
  const action = t(group.endsWith('_review') ? 'todayAgenda.repeat' : 'todayAgenda.learn')
  return <article className={`today-entry-card ${group.startsWith('word_') ? 'is-word' : 'is-topic'} ${group.endsWith('_review') ? 'is-review-card' : 'is-learning-card'}`}>
    {item.level && <span className="today-entry-level">{item.level}</span>}
    <div className="today-entry-copy"><strong>{item.title}</strong><p className={!item.detail ? 'is-blank' : undefined} aria-hidden={!item.detail || undefined}>{item.detail || '\u00a0'}</p></div>
    <div className="today-entry-bottom"><Link className="today-entry-action" aria-label={`${action}: ${item.title}`} to={`${base}/study/${group.startsWith('word_') ? 'vocabulary' : 'topics'}?mode=${group.endsWith('_review') ? 'review' : 'learn'}&${group.startsWith('word_') ? 'word' : 'topic'}=${item.id}`}>{action}<NavigationIcon name="forward"/></Link></div>
  </article>
}

function OpenDeck({courseId, base, group, day, preview, onClose}: {courseId: number; base: string; group: AgendaGroup; day: string; preview:AgendaPage; onClose:() => void}) {
  const {t} = useTranslation()
  const [page, setPage] = useState(1)
  const [closing, setClosing] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const closeStarted = useRef(false)
  const focusPage = useRef(false)
  const query = useQuery({queryKey:agendaKey(courseId, group, day, page, deckPageSize), queryFn:() => learningPathApi.agenda(courseId, group, day, page, deckPageSize), staleTime:30000, placeholderData:previous => previous ?? (page === 1 ? {...preview, page_size:deckPageSize} : undefined)})
  const pages = Math.max(1, Math.ceil((query.data?.total ?? preview.total) / deckPageSize))
  if (query.data && !query.isPlaceholderData && page > pages) setPage(pages)
  useEffect(() => {
    if (focusPage.current && !query.isFetching) {
      focusPage.current = false
      body.current?.closest('.today-deck-content')?.scrollTo({top:0})
      grid.current?.focus({preventScroll:true})
    }
  }, [page, query.isFetching])
  const closeDeck = () => {
    if (closeStarted.current) return
    closeStarted.current = true
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {onClose(); return}
    const content = body.current?.closest<HTMLElement>('.today-deck-content')
    const panel = content?.closest<HTMLElement>('.today-open-deck')
    const veil = panel?.parentElement?.querySelector<HTMLElement>('.today-deck-veil')
    if (panel && content && veil) {
      // Start an interrupted close from its actual visual state, without a flash.
      const surface = getComputedStyle(panel), opacity = surface.opacity, transform = surface.transform
      const contentOpacity = getComputedStyle(content).opacity, veilOpacity = getComputedStyle(veil).opacity
      panel.style.setProperty('--exit-opacity', opacity)
      panel.style.setProperty('--exit-transform', transform)
      panel.style.setProperty('--exit-content-opacity', contentOpacity)
      veil.style.setProperty('--exit-veil-opacity', veilOpacity)
    }
    setClosing(true)
  }
  const changePage = (next:number) => {
    focusPage.current = true
    grid.current?.focus({preventScroll:true})
    setPage(next)
  }
  const visibleTotal = query.data?.total ?? preview.total
  return <Modal cards title={t(`todayAgenda.open_${group}`)} subtitle={t('todayAgenda.count', {count:visibleTotal})} onClose={closeDeck} exiting={closing} onExited={onClose}>
    <div ref={body} className="today-deck-body">
      {query.isError && <div role="alert" className="today-deck-error"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void query.refetch()}>{t('insights.retry')}</button></div>}
      <div className={`today-deck-grid ${group.startsWith('word_') ? 'is-word-deck' : ''}`} ref={grid} role="group" tabIndex={-1} aria-label={t(`todayAgenda.open_${group}`)} aria-busy={query.isFetching}>
        {query.isSuccess && visibleTotal === 0 && <p className="today-agenda-empty">{t(`todayAgenda.empty_${group}`)}</p>}
        {query.data?.items.map(item => <AgendaCard key={item.id} item={item} base={base} group={group}/>)}
        {query.isPlaceholderData && !query.isError && <p role="status" className="today-deck-loading">{t('common.loading')}</p>}
      </div>
      {pages > 1 && <nav className="today-deck-pagination" aria-label={t(`todayAgenda.open_${group}`)}><button className="today-deck-control" disabled={page === 1 || query.isFetching || closing} onClick={() => changePage(page - 1)} aria-label={t('words.previousPage')}>‹</button><span role="status">{t('todayAgenda.page', {page,pages})}</span><button className="today-deck-control" disabled={page >= pages || query.isFetching || closing} onClick={() => changePage(page + 1)} aria-label={t('words.nextPage')}>›</button></nav>}
    </div>
  </Modal>
}
