import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { practiceApi, type PracticeHistory, type PracticeHistoryQuery } from '../api/practice'
import SearchField from './SearchField'
import { ReadingSelect } from './ReadingSelect'
import { PageSizeSelect } from './PageSizeSelect'
import { Modal } from './Modal'


export function ListeningHistory({courseId}: {courseId: number}) {
  const {t, i18n} = useTranslation()
  const {courseSlug} = useParams()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [removing, setRemoving] = useState<PracticeHistory | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const query: PracticeHistoryQuery = {page, pageSize, search, statuses: status === 'all' ? [] : [status], modes: ['listening'], sort}
  const history = useQuery({queryKey: ['practice-history', courseId, query], queryFn: () => practiceApi.historyPage(courseId, query)})
  const total = history.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const date = (value: string) => new Intl.DateTimeFormat(i18n.language, {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(value.endsWith('Z') || /[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`))
  async function remove() {
    if (!removing) return
    setBusy(true); setError('')
    try {
      await practiceApi.delete(courseId, removing.id)
      qc.removeQueries({queryKey: ['practice', courseId, String(removing.id)]})
      setRemoving(null)
      if (history.data?.items.length === 1 && page > 1) setPage(page - 1)
      await qc.invalidateQueries({queryKey: ['practice-history', courseId]})
    } catch {setError(t('studio.error'))} finally {setBusy(false)}
  }
  return <section className="listening-history" aria-label={t('listening.history')}>
    <header className="listening-history-heading"><div><p className="notebook-eyebrow">{t('listening.collection')}</p><h2>{t('listening.history')}</h2><p>{t('listening.savedHint')}</p></div></header>
    <div className="listening-history-tools"><SearchField value={search} onChange={e => {setSearch(e.target.value); setPage(1)}} placeholder={t('listening.search')} aria-label={t('listening.search')}/><ReadingSelect label={t('listening.status')} value={status} options={['all','active','completed'].map(value => ({value, label: t(`listening.${value}`)}))} onChange={value => {setStatus(value); setPage(1)}}/><ReadingSelect label={t('listening.sort')} value={sort} options={['newest','oldest'].map(value => ({value, label: t(`listening.${value}`)}))} onChange={value => {setSort(value as 'newest' | 'oldest'); setPage(1)}}/></div>
    {history.isError ? <div className="studio-error" role="alert">{t('studio.error')} <button className="btn-secondary" onClick={() => void history.refetch()}>{t('insights.retry')}</button></div> : history.isPending ? <p role="status">{t('common.loading')}</p> : !total ? <div className="listening-history-empty"><span aria-hidden="true">◖</span><h3>{t(search || status !== 'all' ? 'listening.noMatches' : 'listening.empty')}</h3><p>{t(search || status !== 'all' ? 'listening.noMatchesHint' : 'listening.emptyHint')}</p></div> : <>
      <div className="listening-history-list">{history.data.items.map(row => <article key={row.id} className="listening-history-card"><div className="listening-history-symbol" aria-hidden="true">◖</div><div className="listening-history-content"><div className="listening-history-meta"><span className={`listening-status ${row.status === 'completed' ? 'is-completed' : ''}`}>{t(`listening.${row.status}`)}</span><span>{row.level}</span><span>{t(row.has_audio ? 'listening.audioSaved' : 'listening.noAudio')}</span></div><Link className="listening-history-title" to={`/languages/${courseSlug}/study/listening/${row.id}`}>{row.title || t('studio.blankPage')}</Link>{row.excerpt && <p className="listening-history-excerpt">{row.excerpt}</p>}<div className="listening-history-detail"><time dateTime={row.updated_at}>{date(row.updated_at)}</time>{row.correct != null && <span>{t('listening.result', {correct: row.correct, total: row.question_count})}</span>}</div></div><div className="listening-history-actions"><Link className="btn-secondary" to={`/languages/${courseSlug}/study/listening/${row.id}`}>{t(row.status === 'active' ? 'listening.resume' : 'listening.open')} <span aria-hidden="true">→</span></Link><button type="button" className="listening-delete" onClick={() => {setError(''); setRemoving(row)}} aria-label={t('listening.deleteNamed', {title: row.title || t('studio.blankPage')})}>{t('listening.delete')}</button></div></article>)}</div>
      <footer className="listening-history-footer"><span>{t('listening.count', {count: total})}</span><div><PageSizeSelect value={pageSize} sizes={[5,10,25]} label={t('words.perPage')} onChange={value => {setPageSize(value); setPage(1)}}/><nav aria-label={t('listening.history')}><button className="btn-icon" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label={t('words.previousPage')}>‹</button><span>{page} / {pages}</span><button className="btn-icon" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label={t('words.nextPage')}>›</button></nav></div></footer>
    </>}
    {removing && <Modal title={t('listening.delete')} onClose={() => {if (!busy) setRemoving(null)}}><p className="reading-muted">{t('listening.deleteConfirm', {title: removing.title || t('studio.blankPage')})}</p>{error && <p role="alert" className="studio-error">{error}</p>}<div className="studio-actions"><button className="btn-secondary" disabled={busy} onClick={() => setRemoving(null)}>{t('common.cancel')}</button><button className="btn-primary" disabled={busy} onClick={() => void remove()}>{t(busy ? 'common.loading' : 'listening.delete')}</button></div></Modal>}
  </section>
}
