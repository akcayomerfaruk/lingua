import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { practiceApi, type ArchivedPracticeMode, type PracticeHistory, type PracticeHistoryQuery } from '../api/practice'
import SearchField from './SearchField'
import { ReadingSelect } from './ReadingSelect'
import { PageSizeSelect } from './PageSizeSelect'
import { ConfirmationDialog } from './ConfirmationDialog'
import { NavigationIcon } from './NavigationIcon'
import { StudyBackControl } from './StudyBackControl'
import { StudyHistoryDays } from './StudyHistoryDays'
import { useCurrentCourse } from '../hooks/useCurrentCourse'

function historyTimestamp(row: PracticeHistory) {
  const date = row.created_at || row.updated_at
  return /(?:Z|[+-]\d\d:\d\d)$/.test(date) ? date : `${date}Z`
}

export function PracticeHistoryPage({courseId, mode}: {courseId: number; mode: 'listening' | ArchivedPracticeMode}) {
  const {t, i18n} = useTranslation()
  const {courseSlug} = useParams()
  const listening = mode === 'listening'
  const modeName = t(`studio.modes.${mode}`)
  const heading = t(listening ? 'listening.history' : 'practiceArchive.title', {mode: modeName})
  const newActivity = t(listening ? 'listening.newListening' : 'practiceArchive.newActivity')
  const base = `/languages/${courseSlug}/study/${mode}`
  const target = useCurrentCourse()?.target_language.code
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const search = params.get('q')?.slice(0,100) ?? ''
  const status = ['active','completed'].includes(params.get('status') ?? '') ? params.get('status')! : 'all'
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  const requestedSize = Number(params.get('size'))
  const pageSize = [5,10,25].includes(requestedSize) ? requestedSize : 5
  const [debouncedSearch, setDebouncedSearch] = useState(search)
  useEffect(()=>{const timer=setTimeout(()=>setDebouncedSearch(search),300); return ()=>clearTimeout(timer)},[search])
  function change(values: Record<string,string | number>) {
    const next = new URLSearchParams(params)
    for (const [key,value] of Object.entries(values)) {
      if (value === '' || key === 'page' && value === 1) next.delete(key)
      else next.set(key,String(value))
    }
    setParams(next,{replace:true})
  }
  const [removing, setRemoving] = useState<PracticeHistory | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const query: PracticeHistoryQuery = {page, pageSize, search:debouncedSearch, statuses: status === 'all' ? [] : [status], modes: [mode], sort}
  const history = useQuery({queryKey: ['practice-history', courseId, query], queryFn: ({signal}) => practiceApi.historyPage(courseId, query, signal), enabled:courseId > 0, placeholderData: keepPreviousData})
  const total = history.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const filtered = Boolean(search.trim() || status !== 'all')
  const showTools = Boolean(search || filtered || total || history.isPlaceholderData || history.isError)
  const time = new Intl.DateTimeFormat(i18n.resolvedLanguage, {timeStyle: 'short'})
  async function remove() {
    if (!removing) return
    setBusy(true); setError('')
    try {
      await practiceApi.delete(courseId, removing.id)
      qc.removeQueries({queryKey: ['practice', courseId, String(removing.id)]})
      setRemoving(null)
      if (history.data?.items.length === 1 && page > 1) change({page:page - 1})
      await qc.invalidateQueries({queryKey: ['practice-history', courseId]})
    } catch {setError(t('studio.error'))} finally {setBusy(false)}
  }
  return <div className="reading-page reading-history-page">
    <StudyBackControl to={base}/>
    <header className="reading-history-header">
      <h1 className="desk-title">{heading}</h1>
      {showTools && <Link to={base} className="btn-secondary"><NavigationIcon name="plus"/>{newActivity}</Link>}
    </header>
    <section className="reading-history-paper" aria-label={heading} aria-busy={history.isFetching}>
    {listening && showTools && <p className="listening-history-note">{t('listening.savedHint')}</p>}
    {showTools && <div className="study-search-row study-history-search-row">
      <SearchField value={search} maxLength={100} onChange={e => change({q:e.target.value,page:1})} placeholder={t('listening.search')} aria-label={t('listening.search')}/>
      <div className="study-search-options">
        {listening && <ReadingSelect label={t('listening.status')} value={status}
          options={['all','active','completed'].map(value => ({value, label: t(`listening.${value}`)}))}
          onChange={value => change({status:value,page:1})}/>}
        <ReadingSelect label={t('listening.sort')} value={sort}
          options={['newest','oldest'].map(value => ({value, label: t(`listening.${value}`)}))}
          onChange={value => change({sort:value,page:1})}/>
      </div>
    </div>}
    {history.isError ? <div className="studio-error" role="alert">{t('studio.error')} <button className="btn-secondary" onClick={() => void history.refetch()}>{t('insights.retry')}</button></div>
      : history.isPending ? <p role="status">{t('common.loading')}</p>
      : !total && !filtered ? <div className="reading-history-welcome">
        <div className="reading-history-mark"><NavigationIcon name="notebooks"/></div>
        <div>
          <h2>{t(listening ? 'listening.empty' : 'practiceArchive.empty')}</h2>
          <p>{t(listening ? 'listening.emptyHint' : 'practiceArchive.emptyHint')}</p>
          <Link to={base} className="btn-primary"><NavigationIcon name="plus"/>{newActivity}</Link>
        </div>
      </div>
      : !total ? <div className="listening-history-empty">
        <h2>{t('listening.noMatches')}</h2>
        {listening && <p>{t('listening.noMatchesHint')}</p>}
      </div> : <>
      <StudyHistoryDays items={history.data.items} locale={i18n.resolvedLanguage} timestamp={historyTimestamp}
        renderEntry={row => {
          const title = row.title || t('studio.blankPage')
          const titleId = `practice-history-title-${row.id}`
          const timestamp = historyTimestamp(row)
          return <li key={row.id}>
            <Link className="study-history-entry" to={`${base}/${row.id}${params.size ? '?' + params : ''}`} aria-labelledby={titleId}
              aria-disabled={history.isPlaceholderData || search !== debouncedSearch || undefined}
              onClick={event=>{if (history.isPlaceholderData || search !== debouncedSearch) event.preventDefault()}}>
              <div className="study-history-copy">
                <h3 id={titleId} lang={row.title ? target : undefined} dir="auto">{title}</h3>
                <div className="study-history-meta">
                  <time dateTime={timestamp}>{time.format(new Date(timestamp))}</time>
                  {row.level && <span className="lesson-level">{row.level}</span>}
                  {listening && <span className={`listening-status ${row.status === 'completed' ? 'is-completed' : ''}`}>{t(`listening.${row.status}`)}</span>}
                  {(listening || row.has_audio) && <span>{t(row.has_audio ? 'listening.audioSaved' : 'listening.noAudio')}</span>}
                  {row.correct != null && <span>{t('listening.result', {correct: row.correct, total: row.question_count})}</span>}
                </div>
                {row.excerpt && row.excerpt !== title && <p className="listening-history-excerpt" lang={target} dir="auto">{row.excerpt}</p>}
              </div>
              <span className="study-history-open" aria-hidden="true">
                <span>{t(row.status === 'active' ? 'listening.resume' : 'listening.open')}</span><NavigationIcon name="forward"/>
              </span>
            </Link>
            <button type="button" className="study-history-delete" disabled={history.isPlaceholderData || search !== debouncedSearch} onClick={() => {setError(''); setRemoving(row)}}
              aria-label={t('listening.deleteNamed', {title})}>{t('listening.delete')}</button>
          </li>
        }}/>
      <footer className="listening-history-footer">
        <span>{t('listening.count', {count: total})}</span>
        <div>
            <PageSizeSelect value={pageSize} sizes={[5,10,25]} label={t('words.perPage')} onChange={value => change({size:value,page:1})}/>
          {(pages > 1 || page > 1) && <nav aria-label={heading}>
            <button className="btn-icon" disabled={(history.data?.page ?? page) <= 1} onClick={() => change({page:(history.data?.page ?? page) - 1})} aria-label={t('words.previousPage')}>‹</button>
            <span>{history.data?.page ?? page} / {pages}</span>
            <button className="btn-icon" disabled={(history.data?.page ?? page) >= pages} onClick={() => change({page:(history.data?.page ?? page) + 1})} aria-label={t('words.nextPage')}>›</button>
          </nav>}
        </div>
      </footer>
    </>}
    {removing && <ConfirmationDialog title={t('listening.delete')} danger busy={busy} onCancel={() => setRemoving(null)} onConfirm={() => void remove()}><p>{t(listening ? 'listening.deleteConfirm' : 'practiceArchive.deleteConfirm', {title: removing.title || t('studio.blankPage')})}</p>{error && <p className="studio-error" role="alert">{error}</p>}</ConfirmationDialog>}
    </section>
  </div>
}
