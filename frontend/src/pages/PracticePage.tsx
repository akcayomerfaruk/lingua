import { StudyBackControl } from '../components/StudyBackControl'
import { StudyPageHeading } from '../components/StudyPageHeading'
import { TransientNotice } from '../components/TransientNotice'
import { useTransientPractice } from '../hooks/useTransientPractice'
import { ReadingPage } from './ReadingPage'
import { ReadingHistoryPage } from './ReadingHistoryPage'
import { WritingWorkshop } from '../components/WritingWorkshop'
import { ChatWorkspace } from '../components/ChatWorkspace'
import { ListeningSession, ListeningSetup } from './ListeningPage'
import { ReadingSelect } from '../components/ReadingSelect'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { PracticeHistoryPage } from '../components/PracticeHistoryPage'
import { PracticeFinishDialog } from '../components/PracticeFinishDialog'
import { NavigationIcon } from '../components/NavigationIcon'
import '../reading.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { modes, isArchivableMode, discardUnopenedPractice, practiceApi, practiceKey, hasLivePractice, type PracticeMode, type PracticeSession } from '../api/practice'
import { aiSettingsApi } from '../api/aiModels'
import { features } from '../api/backend'
import { ApiError } from '../api/client'


const SpeakingWorkspace = lazy(() => import('../components/SpeakingWorkspace').then(m => ({default: m.SpeakingWorkspace})))

export function PracticePage() {
  const location = useLocation()
  const { mode, sessionId, courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
  const courseId = useLanguageId()
  const historyMode = mode === 'listening' || isArchivableMode(mode) ? mode : null
  const historyOpen = historyMode && sessionId === 'history'
  const practiceSessionId = mode !== 'reading' && !historyOpen && sessionId ? Number(sessionId) : undefined
  const archivedSession = isArchivableMode(mode) && practiceSessionId !== undefined && practiceSessionId > 0
  useTransientPractice(courseId, practiceSessionId)
  const { t } = useTranslation()
  const session = useQuery({queryKey: practiceKey(courseId, sessionId, mode), queryFn: () => practiceApi.get(courseId, Number(sessionId), mode), enabled: practiceSessionId !== undefined && (mode === 'grammar' || mode === 'listening' || archivedSession || hasLivePractice(courseId, practiceSessionId)) && modes.includes(mode as PracticeMode)})
  if (!modes.includes(mode as PracticeMode)) return <Navigate to={`${base}/study`} replace/>
  if (mode === 'reading') {
    if (sessionId === 'history') return <ReadingHistoryPage key={courseId} courseId={courseId}/>
    return sessionId ? <Navigate to={`${base}/study/reading`} replace/> : <ReadingPage key={courseId} courseId={courseId}/>
  }
  if (historyMode && historyOpen) return <PracticeHistoryPage key={`${courseId}:${historyMode}`} courseId={courseId} mode={historyMode}/>
  if (mode === 'listening' && !sessionId && new URLSearchParams(location.search).get('view') === 'history') {
    return <Navigate to={`${base}/study/listening/history`} replace/>
  }
  if (mode === 'listening' && !sessionId) return <ListeningSetup key={courseId} courseId={courseId} base={`${base}/study/listening`}/>
  if (sessionId && mode !== 'grammar' && mode !== 'listening' && !archivedSession && !hasLivePractice(courseId, Number(sessionId))) return <Navigate to={`${base}/study/${mode}`} replace/>
  if (!sessionId) return <PracticeSetup key={`${courseId}-${mode}`} mode={mode as PracticeMode} courseId={courseId}/>
  if (session.isError) return <div role="alert"><p>{t('studio.error')}</p><button className="btn-secondary" onClick={() => void session.refetch()}>{t('insights.retry')}</button></div>
  if (!session.data) return <p>{t('common.loading')}</p>
  if (archivedSession && (session.data.mode !== mode || !session.data.state.saved_to_history)) return <Navigate to={`${base}/study/${mode}/history`} replace/>
  if (mode === 'listening') {
    const setup = `${base}/study/listening`
    const history = `${setup}/history${location.search}`
    if (session.data.mode !== 'listening') return <Navigate to={history} replace/>
    return <ListeningSession key={`${courseId}-${sessionId}`} initial={session.data} courseId={courseId}
      backUrl={location.state?.listeningFromSetup ? setup : history}/>
  }
  if (session.data.state.program) return <Navigate to={`${base}/study/topics`} replace/>
  if (mode === 'chat') return <ChatWorkspace key={`${courseId}-${sessionId}`} initial={session.data} courseId={courseId}/>
  if (mode === 'speaking') return <Suspense fallback={<p>{t('common.loading')}</p>}><SpeakingWorkspace key={`${courseId}-${sessionId}`} initial={session.data} courseId={courseId}/></Suspense>
  return <PracticeWorkspace key={`${courseId}-${sessionId}`} initial={session.data} courseId={courseId} preparationError={location.state?.preparationError}/>
}

function PracticeSetup({mode, courseId}: {mode: PracticeMode; courseId: number}) {
  const { courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [source, setSource] = useState('free')
  const [topic, setTopic] = useState('')
  const [customTopic, setCustomTopic] = useState(false)
  const [level, setLevel] = useState('auto')
  const [wordSelection, setWordSelection] = useState('auto')
  const [topicSelection, setTopicSelection] = useState('auto')
  const [writingFormat, setWritingFormat] = useState('essay')
  const [wordIds, setWordIds] = useState<number[]>([])
  const [topicIds, setTopicIds] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(true)
  const entering = useRef(false)
  const hasHistory = isArchivableMode(mode)
  useEffect(() => {mounted.current = true; return () => {mounted.current = false}}, [])
  async function start() {
    if (busy) return
    if (customTopic && !topic.trim()) {setError(t('listening.topicRequired')); return}
    setBusy(true); setError('')
    let created: PracticeSession | undefined
    try {
      const result = await practiceApi.create(courseId, {
        mode,
        source, level, topic: customTopic ? topic : '',
        word_selection: wordSelection, topic_selection: topicSelection,
        writing_format: mode === 'chat' ? null : writingFormat,
        word_ids: wordIds, topic_ids: topicIds,
      })
      created = result
      if (!mounted.current) {discardUnopenedPractice(courseId, result.id); return}
      if (mode === 'writing') await practiceApi.action(courseId,result,'generate')
      if (!mounted.current) {discardUnopenedPractice(courseId, result.id); return}
      entering.current = true
      navigate(`${base}/study/${mode}/${result.id}`)
    } catch (e) {
      if (!mounted.current) {if (created) discardUnopenedPractice(courseId, created.id); return}
      if (mode === 'writing' && created) {
        entering.current = true
        navigate(`${base}/study/${mode}/${created.id}`, {state: {preparationError: e instanceof ApiError ? e.code ?? 'provider_unavailable' : 'provider_unavailable'}})
      } else setError(t('studio.error'))
    } finally { if (mounted.current) setBusy(false) }
  }
  return <div className="studio-setup study-preparation" data-study-mode={mode}>
    <StudyBackControl to={`${base}/study`}/>
    <TransientNotice draft active={!!topic.trim()} allowLeave={() => entering.current}/>
    <StudyPageHeading title={t(`studio.modes.${mode}`)} description={t(`studio.descriptions.${mode}`)} icon={mode === 'speaking' ? 'microphone' : mode === 'writing' ? 'notebooks' : 'study'}>
      {hasHistory && <Link className="btn-secondary spread-action" to={`${base}/study/${mode}/history`} aria-disabled={busy || undefined}
        tabIndex={busy ? -1 : undefined} onClick={event=>{if (busy) event.preventDefault()}}>
        <NavigationIcon name="journal"/>{t('practiceArchive.title', {mode:t(`studio.modes.${mode}`)})}
      </Link>}
    </StudyPageHeading>
    <div className="studio-paper"><fieldset className="studio-setup-fields" disabled={busy}>
      <section className="reading-topic-choice" aria-label={t('reading.topic')}>
        <div className="reading-topic-heading"><span>{t('reading.topic')}</span><div className="reading-topic-modes" role="group" aria-label={t('reading.topic')}>
          <button type="button" aria-pressed={!customTopic} className={!customTopic ? 'is-active' : ''} onClick={() => setCustomTopic(false)}>{t('reading.topicAutomatic')}</button>
          <button type="button" aria-pressed={customTopic} aria-controls="studio-custom-topic" className={customTopic ? 'is-active' : ''} onClick={() => setCustomTopic(true)}>{t('reading.topicCustom')}</button>
        </div></div>
        {customTopic && <input id="studio-custom-topic" className="reading-topic-input" aria-label={t('reading.topic')} maxLength={500} value={topic} onChange={e => setTopic(e.target.value)} placeholder={t('reading.topicPlaceholder')}/>}
      </section>
      <div className="studio-menu-grid">
        <ReadingSelect label={t('studio.level')} value={level} onChange={setLevel} options={['auto','A1','A2','B1','B2','C1','C2'].map(value => ({value, label: value === 'auto' ? t('journey.auto') : value}))}/>
        {mode === 'writing' && <ReadingSelect label={t('journey.format')} value={writingFormat} onChange={setWritingFormat} options={['essay','article','journal','letter','opinion'].map(value => ({value,label:t(`journey.${value}`)}))}/>}
      </div>
      <ReadingNotebookSources mode={mode} courseId={courseId} source={source} setSource={setSource} wordMode={wordSelection} setWordMode={setWordSelection} topicMode={topicSelection} setTopicMode={setTopicSelection} wordIds={wordIds} setWordIds={setWordIds} topicIds={topicIds} setTopicIds={setTopicIds}/>
      {error && <p role="alert">{error}</p>}
      <footer className="study-setup-actions">
        <p className="studio-note" role={busy ? 'status' : undefined}>{t(mode === 'writing' ? busy ? 'writingReview.preparing' : level === 'auto' ? 'writingReview.autoLevelHint' : 'studio.independent' : 'studio.independent')}</p>
        <button className="btn-primary spread-action" disabled={busy} onClick={() => void start()}>{t(busy ? 'common.loading' : 'studio.start')}</button>
      </footer>
    </fieldset></div>
  </div>
}

export function PracticeWorkspace({initial, courseId, topicStudy = false, preparationError}: {initial: PracticeSession; courseId: number; topicStudy?: boolean; preparationError?: string}) {
  const { courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
  const location = useLocation()
  const target = useCurrentCourse()?.target_language.code
  const { t } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [session, setSession] = useState(initial)
  const current = useRef(initial)
  const mounted = useRef(true)
  useEffect(() => {mounted.current = true; return () => {mounted.current = false}}, [])
  const [text, setText] = useState(initial.state.draft)
  const latestText = useRef(text)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(preparationError ? t(`studio.errors.${preparationError}`, {defaultValue: t('studio.error')}) : '')
  const [saved, setSaved] = useState(false)
  const [answers, setAnswers] = useState<(number | null)[]>(initial.state.results?.map(x => x.selected) ?? initial.state.selections ?? [])
  const messagesElement = useRef<HTMLDivElement>(null)
  const followMessages = useRef(true)
  useEffect(() => { if (followMessages.current && messagesElement.current) messagesElement.current.scrollTop = messagesElement.current.scrollHeight }, [session.state.messages.length])
  const chain = useRef(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const active = session.status === 'active'
  const settings = useQuery({queryKey: ['ai-settings'], queryFn: aiSettingsApi.read, enabled:active})
  const [finishOpen, setFinishOpen] = useState(false)
  const hasHistory = session.state.saved_to_history
  const historyUrl = `${base}/study/${session.mode}/history${location.search}`
  const quiz = ['reading', 'grammar'].includes(session.mode)
  const state = session.state
  function markSaved() {
    if (latestText.current === current.current.state.draft) {
      setSaved(true)
    }
  }

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const retry = useRef<(() => void) | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  function errorText(e: unknown) { return t(`studio.errors.${e instanceof ApiError ? e.code : 'provider_unavailable'}`, {defaultValue: t('studio.error')}) }
  function update(next: PracticeSession, invalidate = true) {
    if (!mounted.current) return
    current.current = next; setSession(next)
    qc.setQueryData(['practice', courseId, String(next.id)], next)
    if (invalidate) {
      void qc.invalidateQueries({queryKey: ['practice-history', courseId]})
      void qc.invalidateQueries({queryKey: ['practice-summary', courseId]})
    }
  }
  function action(name: string, extra: object = {}): Promise<void> {
    const operation = chain.current.then(async () => {
      setBusy(name !== 'draft' && name !== 'transcript'); setError('')
      try {
        const next = await practiceApi.action(courseId, current.current, name, extra)
        if ((name === 'finish' || name === 'archive_finish') && current.current.id < 0) {
          if (name === 'archive_finish' && !next.archive_id) throw new Error('Missing archive acknowledgement')
          // A completion receipt has no content; never render it as an active session.
          current.current = {...current.current, status:'completed', revision:next.revision}
          void qc.invalidateQueries({queryKey:['languages',courseId]})
        } else update(next)
      }
      catch (e) {
        if (e instanceof ApiError && e.status === 409) update(await practiceApi.get(courseId, initial.id))
        setError(errorText(e)); throw e
      } finally { if (mounted.current) setBusy(false) }
    })
    chain.current = operation.catch(() => {})
    return operation
  }
  function edit(value: string) {
    setText(value); latestText.current = value; setSaved(false)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void action('draft', {text: value}).then(markSaved).catch(() => {}) }, 900)
  }
  async function submit(name: string, extra: object = {}, requestId = crypto.randomUUID()) {
    retry.current = () => { void submit(name, extra, requestId) }
    setCanRetry(true)
    if (timer.current) clearTimeout(timer.current)
    try {
      const finishesTransient = initial.id < 0 && (name === 'finish' || name === 'archive_finish')
      if (!finishesTransient && text !== current.current.state.draft) await action('draft', {text})
      await action(name, {...extra, request_id:requestId})
      if (finishesTransient) {
        void qc.invalidateQueries({queryKey:['practice-history',courseId]})
        navigate(name === 'archive_finish' ? historyUrl : `${base}/study`, {replace: true})
        return
      }
      if (name === 'message') { setText(''); latestText.current = '' }
      markSaved()
    } catch { /* error already visible; local draft preserved */ }
  }
  async function carry(mode: PracticeMode) {
    if (busy) return
    retry.current = () => { void carry(mode) }
    setCanRetry(true); setBusy(true); setError('')
    if (timer.current) clearTimeout(timer.current)
    try {
      if (active && text !== current.current.state.draft) await action('draft', {text})
      const next = await practiceApi.create(courseId, {mode, source: 'free', level: state.level || 'auto', material: state.material?.passage || text || state.input_material})
      if (!mounted.current) {discardUnopenedPractice(courseId, next.id); return}
      navigate(`${base}/study/${mode}/${next.id}`)
    } catch (cause) {if (mounted.current) setError(errorText(cause))}
    finally {if (mounted.current) setBusy(false)}
  }
  return <div className={`studio-workspace${session.mode === 'writing' ? ' writing-workspace' : ''}`} data-study-mode={session.mode}>
    <div className="studio-topline">
      <StudyBackControl to={hasHistory ? historyUrl : `${base}/study${topicStudy ? '/topics' : ''}`}/>
      <div className="studio-session-meta">
        {state.level && <span className="session-status notebook-entry-chip">{state.level}</span>}
        <span className="session-status" data-active={active}>{t(active ? 'studio.active' : 'studio.completed')}</span>
      </div>
    </div>
    {session.id < 0 && <TransientNotice active={active} compact={session.mode === 'writing'} allowLeave={() => current.current.status === 'completed'}/>}
    <header className="studio-session-heading">
      <p>{t(`studio.modes.${topicStudy ? 'topics' : session.mode}`)}</p>
      <h1 className="desk-title session-title" lang={state.assignment?.title || state.material?.title ? target : undefined} dir="auto">{state.history_title || state.assignment?.title || state.material?.title || state.topic || t('studio.blankPage')}</h1>
      {state.words.length > 0 && <div className="studio-vocabulary">{state.words.map((w, i) => <span key={i}>{w}</span>)}</div>}
    </header>
    {error && !finishOpen && <div className="studio-error" role="alert">{error} {canRetry && <button className="btn-secondary" disabled={busy} onClick={() => retry.current?.()}>{t('insights.retry')}</button>} <Link to="/settings">{t('studio.settings')}</Link></div>}
    {finishOpen && <PracticeFinishDialog busy={busy} error={error} onClose={()=>setFinishOpen(false)}
      onFinish={archive=>void submit(archive ? 'archive_finish' : 'finish', archive ? {text} : {})}/>}
    <div className="studio-paper">
      {session.mode === 'writing' && <WritingWorkshop session={session} text={text} busy={busy} saved={saved} target={target}
        onEdit={edit} onEvaluate={()=>void submit('evaluate',{text})} onGenerate={()=>void submit('generate')} onHint={()=>void submit('hint')}/>}

      {session.mode !== 'writing' && !quiz && state.input_material && <details><summary>{t('studio.ownText')}</summary><p className="studio-passage">{state.input_material}</p></details>}
      {quiz && !state.material && <div className="studio-empty"><h2>{t('studio.materialTitle')}</h2><p>{t('studio.materialHint')}</p><button className="btn-primary" disabled={busy || !active} onClick={() => void submit('generate')}>{t(busy ? 'common.loading' : 'studio.generate')}</button></div>}
      {state.material && <>
        <p className="studio-passage">{state.material.passage}</p>
        <section className="studio-questions"><h2>{t(session.mode === 'grammar' ? 'studio.exercises' : 'studio.checkUnderstanding')}</h2>{state.material.questions.map((q, i) => <fieldset key={i} disabled={busy || !active || !!state.results}><legend>{i + 1}. {q.question}</legend>{q.options.map((option, j) => <label key={j} className={state.results && q.answer === j ? 'is-correct' : ''}><input type="radio" name={`q-${i}`} checked={answers[i] === j} onChange={() => {const result = state.material!.questions.map((_, index) => index === i ? j : answers[index] ?? null); setAnswers(result);}}/>{option}</label>)}{state.results && <div className="studio-answer"><strong>{t(state.results[i].correct ? 'studio.correct' : 'studio.tryAgain')}</strong><p>{q.explanation}</p>{q.evidence && <blockquote>{q.evidence}</blockquote>}</div>}</fieldset>)}{!state.results && <button className="btn-primary" disabled={busy || !active || state.material.questions.some((_, i) => answers[i] == null)} onClick={() => void submit('answers', {answers})}>{t('studio.check')}</button>}</section>
      </>}
      {(session.mode === 'chat' || session.mode === 'speaking') && <div ref={messagesElement} onScroll={e => {const el=e.currentTarget; followMessages.current=el.scrollHeight-el.scrollTop-el.clientHeight<50}} className="studio-messages" tabIndex={0} role="log" aria-label={t('studio.transcript')}>{state.messages.length === 0 && <p>{t('studio.conversationHint')}</p>}{state.messages.map((m, i) => <article key={i} className={m.role === 'user' ? 'is-user' : ''}><small>{t(m.role === 'user' ? 'studio.you' : 'studio.partner')}</small><p>{m.text}</p>{m.notes?.map((note,j) => <aside key={j} className={`language-note note-${note.kind}`}><strong>{({minor:'?',major:'??',good:'!',excellent:'!!'} as Record<string,string>)[note.kind]} {t(`journey.${note.kind}`)}</strong><blockquote>{note.quote}</blockquote><p>{note.explanation}</p>{note.suggestion && <p>{note.suggestion}</p>}</aside>)}{m.correction && <details><summary>{t('studio.correction')}</summary><p>{m.correction}</p></details>}</article>)}</div>}
      {session.mode === 'chat' && <><label className="studio-editor-label">{t('studio.yourMessage')}<textarea rows={3} maxLength={20000} value={text} disabled={!active || busy} onChange={e => edit(e.target.value)} placeholder={t('studio.writePlaceholder')}/></label><div className="studio-editor-status"><span>{t(saved ? 'studio.saved' : 'studio.draftLocal')}</span><span>{text.trim() ? text.trim().split(/\s+/).length : 0} {t('nav.words')}</span></div>{active && <button className="btn-primary" disabled={busy || !text.trim()} onClick={() => void submit('message', {text})}>{t(busy ? 'common.loading' : 'studio.send')}</button>}</>}
      {session.mode !== 'writing' && state.feedback && <section className="studio-feedback"><p className="notebook-eyebrow">{t('studio.feedback')}</p><h2>{state.feedback.task_status ? t(`writingReview.${state.feedback.task_status}`) : state.feedback.summary}</h2>{state.feedback.requirements?.map(row => <div className="writing-requirement" key={row.requirement}><h3>{row.requirement}</h3><p><strong>{t(`writingReview.${row.status}`)}</strong> — {row.verification_uncertain ? t('writingReview.evidenceUncertain') : row.explanation}</p>{row.evidence && <blockquote>{row.evidence}</blockquote>}</div>)}<div className="studio-feedback-columns">{state.feedback.strengths.length > 0 && <div><h3>{t('studio.strengths')}</h3><ul>{state.feedback.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}<div><h3>{t('studio.improvements')}</h3><ul>{state.feedback.improvements.map((x, i) => <li key={i}>{x}</li>)}</ul></div></div>{state.feedback.revision_needs_review && <p className="studio-note" role="status">{t('writingReview.revisionWarning')}</p>}{state.feedback.revision && <details><summary>{t('studio.suggestedRevision')}</summary><p className="studio-passage">{state.feedback.revision}</p></details>}<small>{t('studio.feedbackNotice')}</small></section>}
      {session.mode !== 'writing' && state.versions.length > 0 && <details><summary>{t('studio.versions')} ({state.versions.length})</summary>{state.versions.map((v, i) => <details key={i}><summary>{i + 1}</summary><p className="studio-passage">{v.text}</p><p>{v.feedback.task_status ? t(`writingReview.${v.feedback.task_status}`) : v.feedback.summary}</p></details>)}</details>}
      {session.mode !== 'writing' && state.hint && <aside className="studio-hint">{state.hint}</aside>}
    </div>
    <div className="studio-actions">{active && <>{session.mode !== 'writing' && <button className="btn-secondary" disabled={busy} onClick={() => void submit('hint')}>{t('studio.hint')}</button>}{['chat', 'speaking'].includes(session.mode) && <button className="btn-secondary" disabled={busy || !state.messages.length} onClick={() => void submit('evaluate')}>{t('studio.evaluate')}</button>}<button className="btn-secondary" disabled={busy} onClick={() => {if (session.id < 0) {setError(''); setFinishOpen(true)} else void submit('finish')}}>{t('studio.finish')}</button></>}</div>
    <section className="studio-carry"><h2>{t('studio.continueWith')}</h2><p>{t('studio.optional')}</p><div className="studio-actions">{(['chat', 'speaking', 'writing'] as const).filter(x => x !== session.mode && (features.liveSpeaking || x !== 'speaking')).map(mode => <button className="btn-secondary" key={mode} disabled={busy} onClick={() => void carry(mode)}>{t(`studio.modes.${mode}`)}</button>)}</div></section>
    {active && settings.data && <p className="studio-model">{t('studio.selectedModel')} · {state.active_model || settings.data[session.mode === 'speaking' ? 'live' : 'text'].models[0]} · <Link to="/settings">{t('studio.settings')}</Link></p>}
  </div>
}

