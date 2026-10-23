import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { learningPathApi, type ContextLesson } from '../api/learningPath'
import { wordsApi } from '../api/words'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { NotebookLesson } from '../components/NotebookLesson'
import SearchField from '../components/SearchField'
import { ListPagination, type ListPageSize } from '../components/ListPagination'
import { AddWordDialog } from '../components/AddWordDialog'
import { ApiError } from '../api/client'
import { StudyModeChoice } from '../components/StudyModeChoice'
import { studyMode } from '../lib/studyMode'
import { type StudyMode } from '../lib/studyMode'

export function ContextVocabularyPage() {
  const {courseSlug} = useParams()
  const [params] = useSearchParams()
  return <VocabularyWorkspace key={`${courseSlug}:${params.toString()}`}/>
}

function VocabularyWorkspace() {
  const {t} = useTranslation()
  const id = useLanguageId()
  const course = useCurrentCourse()
  const {courseSlug} = useParams()
  const [params, setParams] = useSearchParams()
  const lessonId = Number(params.get('lesson'))
  const wordId = Number(params.get('word'))
  const mode = studyMode(params.get('mode')) ?? (lessonId > 0 || wordId > 0 ? null : 'review')
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<ListPageSize>(10)
  const [startingWord, setStartingWord] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [lesson, setLesson] = useState<ContextLesson | null>(null)
  const [opening, setOpening] = useState(lessonId > 0 || wordId > 0)
  const words = useQuery({queryKey: ['learning-path', id, 'words', mode, search, page, pageSize], queryFn: () => wordsApi.page(id, {page, page_size: pageSize, search, sort: 'term_asc', statuses:mode === 'review' ? ['reviewing'] : ['new','learning']}), enabled:!!mode && !lessonId && !wordId})
  if (words.data && page > Math.max(1, words.data.total_pages)) setPage(Math.max(1, words.data.total_pages))
  useEffect(() => {
    let active = true
    if (lessonId > 0 || wordId > 0) {
      const request = qc.fetchQuery({queryKey:['learning-path',id,'open-word',lessonId,wordId], queryFn:() => lessonId > 0 ? learningPathApi.open(id, lessonId) : learningPathApi.create(id, {word_id:wordId}), staleTime:0, retry:false})
      request.then(value => {if (active) {setLesson(value); void qc.invalidateQueries({queryKey:['languages',id]})}})
        .catch(cause => {if (active) setError(failureKey(cause))})
        .finally(() => {if (active) setOpening(false)})
    }
    return () => {active = false}
  }, [id, lessonId, wordId, qc])
  const base = `/languages/${courseSlug}`
  function failureKey(cause: unknown) {
    if (cause instanceof ApiError && cause.code) return cause.code === 'missing_meaning' ? 'path.missingMeaning' : `studio.errors.${cause.code}`
    return 'path.error'
  }
  function accept(value: ContextLesson) {
    setLesson(value)
    setParams({lesson: String(value.id), mode:mode ?? (value.review_stage > 0 ? 'review' : 'learn')})
    void qc.invalidateQueries({queryKey: ['learning-path', id, 'lessons']})
    void qc.invalidateQueries({queryKey: ['languages', id]})
  }
  function chooseMode(value: StudyMode) {setParams({mode:value})}
  function closeLesson() {setParams({mode:mode ?? (lesson && lesson.review_stage > 0 ? 'review' : 'learn')})}
  async function start(wordId: number) {
    if (busy) return
    setStartingWord(wordId); setBusy(true); setError('')
    try {accept(await learningPathApi.create(id, {word_id: wordId}))}
    catch (cause) {setError(failureKey(cause))} finally {setBusy(false); setStartingWord(null)}
  }
  return <div className="learning-path"><Link className="studio-back" to={`${base}/study`}>← {t('desk.study')}</Link><header><p className="notebook-eyebrow">{t('path.contextLabel')}</p><h1 className="desk-title">{t('studio.modes.words')}</h1><p className="notebook-description">{t('path.contextHint')}</p></header>
    {(words.isError || (error && (lesson || lessonId > 0 || wordId > 0))) && <p role="alert" className="studio-error">{t(error || 'path.error', {defaultValue: t('path.error')})}</p>}
    {opening ? <p>{t('common.loading')}</p> : lesson ? <NotebookLesson key={lesson.id} initial={lesson} courseId={id} langCode={course?.target_language.code ?? 'en'} onClose={closeLesson}/> : <>
      <StudyModeChoice mode={mode} onChange={chooseMode} disabled={busy}/>
      {mode &&
      <section className="studio-paper vocabulary-picker">
        <div className="path-heading"><h2>{t('path.chooseWord')}</h2>{mode === 'learn' && <button className="btn-ghost" onClick={() => setAddOpen(true)}>{t('words.add')}</button>}</div>
        <>
          <SearchField value={search} onChange={e => {setSearch(e.target.value); setPage(1)}} placeholder={t('words.searchPlaceholder')} aria-label={t('words.searchPlaceholder')}/>
          <div className="vocabulary-picker-columns" aria-hidden="true"><span>{t('words.fields.term')}</span><span>{t('studio.meaning')}</span><span /></div>
          <div className="vocabulary-picker-list" aria-busy={words.isFetching}>
            {words.isPending ? <p role="status" className="vocabulary-picker-empty">{t('common.loading')}</p> : words.isError ? <button className="btn-secondary" onClick={() => void words.refetch()}>{t('insights.retry')}</button> : words.data?.items.length ? words.data.items.map(word => <div className="vocabulary-picker-row" key={word.id}>
              <span className="vocabulary-picker-term"><strong>{word.term}</strong><small>{[word.part_of_speech ? t(`words.partsOfSpeech.${word.part_of_speech}`, {defaultValue: word.part_of_speech}) : '', word.level].filter(Boolean).join(' · ')}</small></span>
              <span className="vocabulary-picker-meaning">{word.primary_meaning || '—'}</span>
              <button type="button" className="btn-primary vocabulary-picker-action" disabled={busy} aria-label={`${t(mode === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')} · ${word.term}`} aria-describedby={error ? 'vocabulary-start-error' : undefined} onClick={() => void start(word.id)}>{t(startingWord === word.id ? 'common.loading' : mode === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</button>
            </div>) : <p role="status" className="vocabulary-picker-empty">{t(search ? 'words.noResults' : `studySelection.empty${mode === 'review' ? 'Review' : 'Learn'}`)}</p>}
          </div>
          {!!words.data?.total && <ListPagination kind="words" page={page} pageSize={pageSize} total={words.data.total} totalPages={words.data.total_pages} onPage={setPage} onPageSize={size => {setPageSize(size); setPage(1)}} />}
        </>
        {error && <p id="vocabulary-start-error" role="alert" className="studio-error">{t(error, {defaultValue: t('path.error')})}</p>}
      </section>}

    </>}
    {addOpen && course && <AddWordDialog course={course} onClose={() => setAddOpen(false)} onCreated={word => {
      setSearch(word.term); setPage(1)
    }} />}
  </div>
}
