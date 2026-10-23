import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { learningPathApi, type ContextLesson } from '../api/learningPath'
import { NotebookLesson } from '../components/NotebookLesson'
import { ApiError } from '../api/client'
import { topicsApi } from '../api/topics'
import { practiceApi } from '../api/practice'
import SearchField from '../components/SearchField'
import { ListPagination, type ListPageSize } from '../components/ListPagination'
import { StudyModeChoice } from '../components/StudyModeChoice'
import { studyMode } from '../lib/studyMode'
import { type StudyMode } from '../lib/studyMode'

export function ContextTopicPage() {
  const {courseSlug} = useParams()
  const [params] = useSearchParams()
  return <TopicWorkspace key={`${courseSlug}:${params.toString()}`}/>
}

function TopicWorkspace() {
  const { courseSlug, sessionId } = useParams()
  const id = useLanguageId()
  const { t } = useTranslation()
  const course = useCurrentCourse()
  const [params, setParams] = useSearchParams()
  const lessonId = Number(params.get('lesson'))
  const topicId = Number(params.get('topic'))
  const mode = studyMode(params.get('mode')) ?? (lessonId > 0 || topicId > 0 ? null : 'review')
  const closeLesson = () => setParams({mode:mode ?? (lesson && lesson.review_stage > 0 ? 'review' : 'learn')})
  const qc = useQueryClient()
  const [lesson, setLesson] = useState<ContextLesson | null>(null)
  const [opening, setOpening] = useState(lessonId > 0 || topicId > 0)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    if (lessonId > 0 || topicId > 0) {
      const request = qc.fetchQuery({queryKey:['learning-path',id,'open-topic',lessonId,topicId], queryFn:() => lessonId > 0 ? learningPathApi.open(id, lessonId) : learningPathApi.create(id, {topic_id:topicId}), staleTime:0, retry:false})
      request.then(value => {if (active) {setLesson(value); void qc.invalidateQueries({queryKey:['languages',id]})}})
        .catch(cause => {if (active) setError(t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {defaultValue:t('path.error')}))})
        .finally(() => {if (active) setOpening(false)})
    }
    return () => {active = false}
  }, [id, lessonId, topicId, t, qc])
  const base = `/languages/${courseSlug}`
  const session = useQuery({queryKey: ['practice', id, sessionId], queryFn: () => practiceApi.get(id, Number(sessionId)), enabled: !!sessionId})
  if (lessonId > 0 || topicId > 0) return <div className="learning-path"><Link className="studio-back" to={`${base}/study`}>← {t('desk.study')}</Link>{error && <p className="studio-error" role="alert">{error}</p>}{opening ? <p>{t('common.loading')}</p> : lesson ? <NotebookLesson key={lesson.id} initial={lesson} courseId={id} langCode={course?.target_language.code ?? 'en'} onClose={closeLesson}/> : <button className="btn-secondary" onClick={closeLesson}>{t('common.close')}</button>}</div>
  if (!sessionId) return <TopicPicker key={`${id}-${mode}`} courseId={id} base={base} mode={mode} onMode={value => setParams({mode:value})}/>
  if (session.isError) return <div role="alert"><p>{t('studio.error')}</p><button className="btn-secondary" onClick={() => void session.refetch()}>{t('insights.retry')}</button></div>
  if (!session.data) return <p>{t('common.loading')}</p>
  if (session.data.state.program) return <Navigate to={`${base}/study/topics`} replace/>
  if (session.data.mode !== 'grammar') return <Navigate to={`${base}/study`} replace/>
  return <Navigate to={`${base}/study/topics`} replace/>
}

function TopicPicker({courseId, base, mode, onMode}: {courseId: number; base: string; mode: StudyMode | null; onMode: (mode: StudyMode) => void}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<ListPageSize>(10)
  const [startingTopic, setStartingTopic] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const topics = useQuery({queryKey:['languages',courseId,'topic-page',page,pageSize,search,mode], queryFn:() => topicsApi.page(courseId,page,pageSize,search,mode ?? '')})
  const total = topics.data?.total ?? 0
  const totalPages = topics.data?.total_pages ?? 1
  const currentPage = topics.data?.page ?? page
  const items = topics.data?.items ?? []
  async function start(topicId: number) {
    if (busy) return
    setStartingTopic(topicId); setBusy(true); setError('')
    try {
      const lesson = await learningPathApi.create(courseId, {topic_id:topicId})
      navigate(`${base}/study/topics?mode=${mode}&lesson=${lesson.id}`)
    } catch (cause) {setError(t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {defaultValue:t('path.error')}))} finally {setBusy(false); setStartingTopic(null)}
  }
  return <div className="learning-path"><Link className="studio-back" to={`${base}/study`}>← {t('desk.study')}</Link>
    <header><p className="notebook-eyebrow">{t('topics.eyebrow')}</p><h1 className="desk-title">{t('studio.modes.topics')}</h1><p className="notebook-description">{t('studio.descriptions.topics')}</p></header>
    <StudyModeChoice mode={mode} onChange={onMode} disabled={busy}/>
    {mode && <section className="studio-paper vocabulary-picker">
      <div className="path-heading"><h2>{t('path.chooseTopic')}</h2>{mode === 'learn' && <Link className="btn-ghost" to={`${base}/topics?add=1`}>{t('topics.add')}</Link>}</div>
      <SearchField value={search} onChange={e => {setSearch(e.target.value); setPage(1)}} placeholder={t('usability.searchTopics')} aria-label={t('usability.searchTopics')}/>
      <div className="vocabulary-picker-columns" aria-hidden="true"><span>{t('topics.columnTitle')}</span><span>{t('topics.descPlaceholder')}</span><span /></div>
      <div className="vocabulary-picker-list" aria-busy={topics.isFetching}>
        {topics.isLoading ? <p className="vocabulary-picker-empty">{t('common.loading')}</p> : topics.isError ? <button className="btn-secondary" onClick={() => void topics.refetch()}>{t('insights.retry')}</button> : items.length ? items.map(topic => <div className="vocabulary-picker-row" key={topic.id}>
          <span className="vocabulary-picker-term"><strong>{topic.title}</strong><small>{topic.level}</small></span><span className="vocabulary-picker-meaning topic-picker-description">{topic.description}</span><button type="button" className="btn-primary vocabulary-picker-action" disabled={busy} aria-label={`${t(mode === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')} · ${topic.title}`} onClick={() => void start(topic.id)}>{t(startingTopic === topic.id ? 'common.loading' : mode === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</button>
        </div>) : <p className="vocabulary-picker-empty">{t(search ? 'path.noTopicResults' : `studySelection.empty${mode === 'review' ? 'Review' : 'Learn'}`)}</p>}
      </div>
      {total > 0 && <ListPagination kind="topics" page={currentPage} pageSize={pageSize} total={total} totalPages={totalPages} onPage={setPage} onPageSize={size => {setPageSize(size); setPage(1)}}/>}
      {error && <p className="studio-error" role="alert">{error}</p>}
    </section>}
  </div>
}
