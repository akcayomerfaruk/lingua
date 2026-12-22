import { useDeferredValue, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { readingApi, type ReadingHistoryItem } from '../api/reading'
import { ApiError } from '../api/client'
import { StudyBackControl } from '../components/StudyBackControl'
import { StudyPageHeading } from '../components/StudyPageHeading'
import { NavigationIcon } from '../components/NavigationIcon'
import SearchField from '../components/SearchField'
import { StudyHistoryDays, StudyHistorySort } from '../components/StudyHistoryDays'
import { useConfirm } from '../hooks/useConfirm'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { LIST_START } from '../lib/scrollHistory'
import { ReadingPage } from './ReadingPage'

export function ReadingHistoryPage({courseId}: {courseId:number}) {
  const {courseSlug} = useParams()
  const [params] = useSearchParams()
  const id = params.get('reading')
  const base = `/languages/${courseSlug}/study/reading`
  const listParams = new URLSearchParams(params)
  listParams.delete('reading')
  const historyUrl = `${base}/history${listParams.size ? '?' + listParams : ''}`

  if (id) return <ReadingFromHistory key={`${courseId}:${id}`} courseId={courseId} id={id} historyUrl={historyUrl}/>
  return <ReadingHistoryList courseId={courseId} base={base}/>
}

function ReadingFromHistory({courseId,id,historyUrl}: {courseId:number; id:string; historyUrl:string}) {
  const {t} = useTranslation()
  const reading = useQuery({
    queryKey:['reading-archive',courseId,id],
    queryFn:({signal})=>readingApi.openHistory(courseId,id,signal),
    enabled:courseId > 0,
    retry:false,
  })
  if (reading.data) return <ReadingPage courseId={courseId} archive={reading.data} historyUrl={historyUrl}/>
  const error = reading.error
  const missing = error instanceof ApiError && (error.status === 404 || error.status === 422)
  return <div className="reading-page">
    <StudyBackControl to={historyUrl}/>
    <div className="reading-history-empty">
      {error ? <><p role="alert">{t(missing ? 'reading.history.missing' : 'reading.history.loadError')}</p>
        {!missing && <button type="button" className="btn-secondary" onClick={()=>void reading.refetch()}>{t('insights.retry')}</button>}</>
        : <p role="status">{t('common.loading')}</p>}
    </div>
  </div>
}

function ReadingHistoryList({courseId,base}: {courseId:number; base:string}) {
  const {t,i18n} = useTranslation()
  const target = useCurrentCourse()?.target_language.code
  const [params,setParams] = useSearchParams()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const notify = useOperationNotification()
  const [removing,setRemoving] = useState(false)
  const search = params.get('q')?.slice(0,200) ?? ''
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const deferred = useDeferredValue(search)
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  const key = ['reading-history',courseId]
  const history = useQuery({
    queryKey:[...key,deferred,page,sort],
    queryFn:({signal})=>readingApi.history(courseId,deferred,page,sort,signal),
    enabled:courseId > 0,
    placeholderData:keepPreviousData,
  })

  async function remove(item:ReadingHistoryItem) {
    if (removing) return
    const accepted = await confirm({title:t('reading.history.deleteTitle'),message:t('reading.history.deleteHint',{title:item.title}),kind:'delete'})
    if (!accepted) return
    setRemoving(true)
    try {
      await readingApi.deleteHistory(courseId,item.run_id)
      qc.removeQueries({queryKey:['reading-archive',courseId,item.run_id]})
      await qc.invalidateQueries({queryKey:key})
    } catch {
      notify(t('reading.history.deleteError'), 'error')
    } finally {
      setRemoving(false)
    }
  }

  function goToPage(value:number) {
    const next = new URLSearchParams(params)
    if (value === 1) next.delete('page')
    else next.set('page',String(value))
    setParams(next, {state:LIST_START})
  }

  function changeList(key: 'q' | 'sort', value: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (!value || (key === 'sort' && value === 'newest')) next.delete(key)
    else next.set(key, value)
    setParams(next, {replace:true})
  }

  const items = history.data?.items ?? []
  const visiblePage = history.data?.page ?? page
  const pages = history.data?.total_pages ?? 1
  const showSearch = Boolean(search || deferred || items.length || history.isPlaceholderData)
  const emptyHistory = history.isSuccess && !showSearch
  return <div className="reading-page reading-history-page" data-study-mode="reading">
    <StudyBackControl to={base}/>
    <StudyPageHeading title={t('reading.history.title')} icon="journal"/>
    <section className="reading-history-paper" data-list-start tabIndex={-1} aria-busy={history.isFetching || search !== deferred}>
      {showSearch && <div className="study-search-row study-history-search-row">
        <SearchField maxLength={200} value={search} aria-label={t('reading.history.search')} placeholder={t('reading.history.search')}
          onChange={event=>changeList('q',event.target.value)}/>
        <StudyHistorySort value={sort} onChange={order=>changeList('sort',order)}/>
      </div>}
      {history.isError ? <div className="reading-history-empty"><p role="alert">{t('reading.history.loadError')}</p>
        <button type="button" className="btn-secondary" onClick={()=>void history.refetch()}>{t('insights.retry')}</button></div>
        : history.isPending || history.isPlaceholderData ? <p className="reading-history-empty" role="status">{t('common.loading')}</p>
        : emptyHistory ? <div className="reading-history-welcome">
          <div className="reading-history-mark"><NavigationIcon name="notebooks"/></div>
          <div>
            <h2>{t('reading.history.empty')}</h2>
            <p>{t('reading.history.emptyHint')}</p>
          </div>
        </div>
        : items.length === 0 ? <div className="reading-history-empty"><h2>{t('reading.history.noMatches')}</h2></div>
        : <StudyHistoryDays items={items} locale={i18n.resolvedLanguage} timestamp={item=>item.finished_at}
              renderEntry={item=>{
                const next = new URLSearchParams(params)
                next.set('reading',item.run_id)
                const href = `${base}/history?${next}`
                const titleId = `reading-history-title-${item.run_id}`
                return <li key={item.run_id}>
                  <Link className="study-history-entry" to={href} aria-labelledby={titleId}>
                    <div className="study-history-copy">
                      <h3 id={titleId} lang={target} dir="auto">{item.title}</h3>
                      <div className="study-history-meta">
                        <span>{t('reading.wordCount',{count:item.word_count})}</span>
                        {item.level && <span className="lesson-level reading-history-level" aria-label={`${t('reading.level')} ${item.level}`}>{item.level}</span>}
                      </div>
                    </div>
                  </Link>
                  <button className="study-history-delete" type="button" disabled={removing} onClick={()=>void remove(item)}
                    aria-label={t('reading.history.deleteNamed',{title:item.title})}>{t('common.delete')}</button>
                </li>
              }}/>}
      {!history.isPlaceholderData && pages > 1 && <nav className="reading-history-pagination" aria-label={t('reading.history.title')}>
        <button type="button" className="btn-icon pager-arrow" disabled={visiblePage<=1} onClick={()=>goToPage(visiblePage-1)} aria-label={t('words.previousPage')}><NavigationIcon name="previous"/></button>
        <span>{visiblePage} / {pages}</span>
        <button type="button" className="btn-icon pager-arrow" disabled={visiblePage>=pages} onClick={()=>goToPage(visiblePage+1)} aria-label={t('words.nextPage')}><NavigationIcon name="next"/></button>
      </nav>}
    </section>
  </div>
}
