import { TransientNotice } from '../components/TransientNotice'
import { useTransientPractice } from '../hooks/useTransientPractice'
import { StudioInputChoice } from '../components/StudioInputChoice'
import { ReadingPage } from './ReadingPage'
import { StudyText } from '../components/StudyText'
import { ReadingSelect } from '../components/ReadingSelect'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { ListeningHistory } from '../components/ListeningHistory'
import '../reading.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { modes, practiceApi, practicePath, backendUrl, hasLivePractice, prepareListening, type PracticeMode, type PracticeSession } from '../api/practice'
import { ApiError } from '../api/client'


const LivePractice = lazy(() => import('../components/LivePractice').then(m => ({default: m.LivePractice})))

export function PracticePage() {
  const location = useLocation()
  const { mode, sessionId, courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
  const courseId = useLanguageId()
  useTransientPractice(courseId, sessionId ? Number(sessionId) : undefined)
  const { t } = useTranslation()
  const session = useQuery({queryKey: ['practice', courseId, sessionId], queryFn: () => practiceApi.get(courseId, Number(sessionId)), enabled: !!sessionId && (mode === 'grammar' || mode === 'listening' || hasLivePractice(courseId, Number(sessionId))) && mode !== 'reading' && modes.includes(mode as PracticeMode)})
  if (!modes.includes(mode as PracticeMode)) return <Navigate to={`${base}/study`} replace/>
  if (mode === 'reading') return sessionId ? <Navigate to={`${base}/study/reading`} replace/> : <ReadingPage key={courseId} courseId={courseId}/>
  if (sessionId && mode !== 'grammar' && mode !== 'reading' && mode !== 'listening' && !hasLivePractice(courseId, Number(sessionId))) return <Navigate to={`${base}/study/${mode}`} replace/>
  if (!sessionId) return <PracticeSetup key={`${courseId}-${mode}`} mode={mode as PracticeMode} courseId={courseId}/>
  if (session.isError) return <div role="alert"><p>{t('studio.error')}</p><button className="btn-secondary" onClick={() => void session.refetch()}>{t('insights.retry')}</button></div>
  if (!session.data) return <p>{t('common.loading')}</p>
  if (session.data.state.program) return <Navigate to={`${base}/study/topics`} replace/>
  return <PracticeWorkspace key={`${courseId}-${sessionId}`} initial={session.data} courseId={courseId} preparationError={location.state?.preparationError}/>
}

function PracticeSetup({mode, courseId}: {mode: PracticeMode; courseId: number}) {
  const { courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const historyOpen = mode === 'listening' && searchParams.get('view') === 'history'
  const [source, setSource] = useState('free')
  const [entry, setEntry] = useState<'generate' | 'own'>('generate')
  const [topic, setTopic] = useState('')
  const [customTopic, setCustomTopic] = useState(false)
  const [level, setLevel] = useState('auto')
  const [material, setMaterial] = useState('')
  const [wordSelection, setWordSelection] = useState('auto')
  const [topicSelection, setTopicSelection] = useState('auto')
  const [writingFormat, setWritingFormat] = useState('essay')
  const [wordIds, setWordIds] = useState<number[]>([])
  const [topicIds, setTopicIds] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState<'text' | 'audio' | ''>('')
  const [error, setError] = useState('')
  async function start() {
    setBusy(true); setError('')
    let created: PracticeSession | undefined
    try {
      const result = await practiceApi.create(courseId, {mode, source: entry === 'own' ? 'free' : source, level: entry === 'own' ? 'auto' : level, topic: entry === 'generate' && customTopic ? topic : '', material: entry === 'own' ? material : '', word_selection: entry === 'own' ? 'none' : wordSelection, topic_selection: entry === 'own' ? 'none' : topicSelection, writing_format: writingFormat, word_ids: entry === 'own' ? [] : wordIds, topic_ids: entry === 'own' ? [] : topicIds})
      created = result
      if (mode === 'listening') await prepareListening(courseId, result, setStage)
      navigate(`${base}/study/${mode}/${result.id}`)
    } catch (e) {
      if (mode === 'listening' && created) {
        navigate(`${base}/study/listening/${created.id}`, {state: {preparationError: e instanceof ApiError ? e.code ?? 'provider_unavailable' : 'provider_unavailable'}})
      } else setError(t('studio.error'))
    } finally { setBusy(false); setStage('') }
  }
  return <div className="studio-setup"><Link className="studio-back" to={`${base}/study`}>← {t('desk.study')}</Link><header><h1 className="desk-title">{t(`studio.modes.${mode}`)}</h1><p className="notebook-description">{t(`studio.descriptions.${mode}`)}</p></header>
    <StudioInputChoice value={entry} onChange={value => {setEntry(value); if (historyOpen) setSearchParams({})}} disabled={busy} onHistory={mode === 'listening' ? () => setSearchParams({view: 'history'}) : undefined} historySelected={historyOpen}/>
    {historyOpen ? <ListeningHistory courseId={courseId}/> : <>
    <div className="studio-paper"><fieldset className="studio-setup-fields" disabled={busy}>
      {entry === 'own' ? <label className="reading-own-paper"><span className="reading-own-heading">{t('reading.ownTitle')}</span><textarea className="reading-own-text" rows={8} maxLength={15000} value={material} onChange={e => setMaterial(e.target.value)} placeholder={t('reading.pasteHint')}/></label> : <>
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
      <ReadingNotebookSources courseId={courseId} source={source} setSource={setSource} wordMode={wordSelection} setWordMode={setWordSelection} topicMode={topicSelection} setTopicMode={setTopicSelection} wordIds={wordIds} setWordIds={setWordIds} topicIds={topicIds} setTopicIds={setTopicIds}/>
      </>}
      {error && <p role="alert">{error}</p>}<button className="btn-primary" disabled={busy || (entry === 'own' && !material.trim())} onClick={() => void start()}>{t(busy ? stage ? `listening.preparing.${stage}` : 'common.loading' : mode === 'listening' ? 'listening.start' : 'studio.start')}</button><p className="studio-note" role={busy && stage ? 'status' : undefined}>{t(busy && stage ? `listening.preparing.${stage}` : 'studio.independent')}</p>
    </fieldset>{mode === 'listening' && <p className="listening-storage-note">{t('listening.savedHint')}</p>}</div></>}
  </div>
}

export function PracticeWorkspace({initial, courseId, topicStudy = false, preparationError}: {initial: PracticeSession; courseId: number; topicStudy?: boolean; preparationError?: string}) {
  const { courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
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
  const [error, setError] = useState(preparationError && !initial.has_audio ? t(`studio.errors.${preparationError}`, {defaultValue: t('studio.error')}) : '')
  const [stage, setStage] = useState<'text' | 'audio' | ''>('')
  const [saved, setSaved] = useState(false)
  const [answers, setAnswers] = useState<(number | null)[]>(initial.state.results?.map(x => x.selected) ?? initial.state.selections ?? [])
  const [audioUrl, setAudioUrl] = useState('')
  const [speed, setSpeed] = useState(initial.state.audio_speed ?? 1)
  const messagesElement = useRef<HTMLDivElement>(null)
  const followMessages = useRef(true)
  useEffect(() => { if (followMessages.current && messagesElement.current) messagesElement.current.scrollTop = messagesElement.current.scrollHeight }, [session.state.messages.length])
  const audioElement = useRef<HTMLAudioElement>(null)
  const [liveRunning, setLiveRunning] = useState(false)
  const chain = useRef(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastAudioSave = useRef(0)
  const settings = useQuery({queryKey: ['ai-settings'], queryFn: practiceApi.settings})
  const active = session.status === 'active'
  const quiz = ['reading', 'listening', 'grammar'].includes(session.mode)
  const state = session.state
  type Transcript = {request_id: string; text: string; role: 'user' | 'assistant'}
  const transcripts = useRef<Transcript[]>([])
  function pendingTranscripts(): Transcript[] { return transcripts.current }
  const [pendingCount, setPendingCount] = useState(0)
  function saveTranscript(text: string, role: 'user' | 'assistant') {
    const item: Transcript = {request_id: crypto.randomUUID(), text, role}
    const pending = [...pendingTranscripts(), item]
    transcripts.current = pending; setPendingCount(pending.length)
    void sendTranscript(item)
  }
  async function sendTranscript(item: Transcript) {
    try {
      await action('transcript', item)
      const remaining = pendingTranscripts().filter(x => x.request_id !== item.request_id)
      transcripts.current = remaining; setPendingCount(remaining.length)
    } catch { /* retain a local copy for explicit retry */ }
  }
  function markSaved() {
    if (latestText.current === current.current.state.draft) {
      setSaved(true)
    }
  }

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl) }, [audioUrl])
  const retry = useRef<(() => void) | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  function errorText(e: unknown) { return t(`studio.errors.${e instanceof ApiError ? e.code : 'provider_unavailable'}`, {defaultValue: t('studio.error')}) }
  function update(next: PracticeSession) {
    if (!mounted.current) return
    current.current = next; setSession(next)
    qc.setQueryData(['practice', courseId, String(next.id)], next)
    void qc.invalidateQueries({queryKey: ['practice-history', courseId]})
    void qc.invalidateQueries({queryKey: ['practice-summary', courseId]})
  }
  function action(name: string, extra: object = {}): Promise<void> {
    const operation = chain.current.then(async () => {
      setBusy(name !== 'draft' && name !== 'transcript' && name !== 'listening_progress'); setError('')
      try {
        const next = await (name === 'generate' && current.current.mode === 'listening'
          ? prepareListening(courseId, current.current, setStage)
          : practiceApi.action(courseId, current.current, name, extra))
        if (name === 'finish' && current.current.id < 0) {
          // A completion receipt has no content; never render it as an active session.
          current.current = {...current.current, status:'completed', revision:next.revision}
          void qc.invalidateQueries({queryKey:['languages',courseId]})
        } else update(next)
      }
      catch (e) {
        if (name === 'generate' && current.current.mode === 'listening') {
          try {update(await practiceApi.get(courseId, initial.id))} catch { /* keep the last available content */ }
        }
        if (e instanceof ApiError && e.status === 409) update(await practiceApi.get(courseId, initial.id))
        setError(errorText(e)); throw e
      } finally { setBusy(false); setStage('') }
    })
    chain.current = operation.catch(() => {})
    return operation
  }
  function edit(value: string) {
    setText(value); latestText.current = value; setSaved(false)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void action('draft', {text: value}).then(markSaved).catch(() => {}) }, 900)
  }
  async function submit(name: string, extra: object = {}) {
    retry.current = () => { void submit(name, extra) }
    setCanRetry(true)
    if (timer.current) clearTimeout(timer.current)
    try {
      if (!(name === 'finish' && initial.id < 0) && text !== current.current.state.draft) await action('draft', {text})
      await action(name, extra)
      if (name === 'finish' && initial.id < 0) {navigate(`${base}/study`, {replace: true}); return}
      if (name === 'finish' && initial.mode === 'listening') {navigate(`${base}/study/listening?view=history`); return}
      if (name === 'message') { setText(''); latestText.current = '' }
      markSaved()
    } catch { /* error already visible; local draft preserved */ }
  }
  async function loadAudio() {
    retry.current = () => { void loadAudio() }
    setCanRetry(true)
    setBusy(true); setError('')
    try {
      await chain.current
      const response = await fetch(`${backendUrl}${practicePath(courseId)}/${session.id}/audio`, {method: current.current.has_audio ? 'GET' : 'POST'})
      if (!response.ok) { const data = await response.json(); throw new ApiError(response.status, 'audio', data.detail) }
      setAudioUrl(URL.createObjectURL(await response.blob()))
      update(await practiceApi.get(courseId, session.id))
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  useEffect(() => {
    if (initial.mode !== 'listening' || !initial.has_audio) return
    let cancelled = false
    let url = ''
    void fetch(`${backendUrl}${practicePath(courseId)}/${initial.id}/audio`).then(async response => {
      if (!response.ok) throw new Error('audio')
      const blob = await response.blob()
      if (!cancelled) {url = URL.createObjectURL(blob); setAudioUrl(url)}
    }).catch(() => {if (!cancelled) setError(t('studio.error'))})
    return () => {cancelled = true; if (url) URL.revokeObjectURL(url)}
  }, [courseId, initial.id, initial.mode, initial.has_audio, t])
  function audioProgress(force = false) {
    const element = audioElement.current
    if (session.mode !== 'listening' || !element || (!force && Math.abs(element.currentTime - lastAudioSave.current) < 5)) return
    lastAudioSave.current = element.currentTime
    void action('listening_progress', {position: element.currentTime, speed: element.playbackRate}).catch(() => {})
  }
  async function carry(mode: PracticeMode) {
    if (timer.current) clearTimeout(timer.current)
    try {
      if (active && text !== current.current.state.draft) await action('draft', {text})
      const next = await practiceApi.create(courseId, {mode, source: 'free', level: state.level, material: state.material?.passage || text || state.input_material})
      navigate(`${base}/study/${mode}/${next.id}`)
    } catch { /* stay with draft */ }
  }
  return <div className="studio-workspace">{session.id < 0 && <TransientNotice active={active} allowLeave={() => current.current.status === 'completed'}/>}<div className="studio-topline"><Link to={session.mode === 'listening' ? `${base}/study/listening?view=history` : `${base}/study${topicStudy ? '/topics' : ''}`}>← {t(session.mode === 'listening' ? 'listening.history' : topicStudy ? 'studio.modes.topics' : 'desk.study')}</Link><span>{state.level} · {t(active ? 'studio.active' : 'studio.completed')}</span></div><header><p className="notebook-eyebrow">{t(`studio.modes.${topicStudy ? 'topics' : session.mode}`)}</p><h1 className="desk-title">{state.material?.title || state.topic || t('studio.blankPage')}</h1>{state.words.length > 0 && <div className="studio-vocabulary">{state.words.map((w, i) => <span key={i}>{w}</span>)}</div>}</header>
    {error && <div className="studio-error" role="alert">{error} {canRetry && <button className="btn-secondary" disabled={busy} onClick={() => retry.current?.()}>{t('insights.retry')}</button>} <Link to="/settings">{t('studio.settings')}</Link></div>}
    {pendingCount > 0 && <div className="studio-error" role="status">{t('studio.pendingTranscript', {count: pendingCount})}<button className="btn-secondary" disabled={busy} onClick={() => { pendingTranscripts().forEach(item => { void sendTranscript(item) }) }}>{t('insights.retry')}</button></div>}
    <div className="studio-paper">
      {session.mode === 'writing' && <section className="writing-brief">{state.assignment ? <><h2>{state.assignment.title}</h2><p>{state.assignment.prompt}</p></> : active && <button className="btn-secondary" disabled={busy} onClick={() => void submit('generate')}>{t('journey.writingPrompt')}</button>}</section>}
      {!quiz && state.input_material && <details><summary>{t('studio.ownText')}</summary><p className="studio-passage">{state.input_material}</p></details>}
      {quiz && !state.material && <div className="studio-empty"><h2>{t('studio.materialTitle')}</h2><p>{t('studio.materialHint')}</p><button className="btn-primary" disabled={busy || !active} onClick={() => void submit('generate')}>{t(busy ? stage ? `listening.preparing.${stage}` : 'common.loading' : session.mode === 'listening' ? 'listening.start' : 'studio.generate')}</button></div>}
      {state.material && <>
        {session.mode === 'listening' ? <><div className="studio-audio"><h2>{t('studio.listenFirst')}</h2><button className="btn-secondary" disabled={busy || (!active && !session.has_audio)} onClick={() => void loadAudio()}>{t(session.has_audio ? 'studio.reloadAudio' : 'studio.prepareAudio')}</button>{audioUrl && <audio ref={audioElement} controls src={audioUrl} onTimeUpdate={() => audioProgress()} onPause={() => audioProgress(true)} onEnded={() => audioProgress(true)} onLoadedMetadata={() => { const element = audioElement.current; if (element) {element.playbackRate = speed; element.currentTime = Math.min(current.current.state.audio_position ?? 0, Number.isFinite(element.duration) ? element.duration : 0)} }}/>}<ReadingSelect label={t('studio.speed')} value={String(speed)} options={[.75,1,1.25].map(value => ({value:String(value),label:`${value}×`}))} onChange={value => {const v = Number(value); setSpeed(v); if (audioElement.current) {audioElement.current.playbackRate = v; audioProgress(true)}}}/></div><details><summary>{t('studio.transcript')}</summary><StudyText text={state.material.passage}/></details></> : <p className="studio-passage">{state.material.passage}</p>}
        <section className="studio-questions"><h2>{t(session.mode === 'grammar' ? 'studio.exercises' : 'studio.checkUnderstanding')}</h2>{state.material.questions.map((q, i) => <fieldset key={i} disabled={busy || !active || !!state.results}><legend>{i + 1}. {q.question}</legend>{q.options.map((option, j) => <label key={j} className={state.results && q.answer === j ? 'is-correct' : ''}><input type="radio" name={`q-${i}`} checked={answers[i] === j} onChange={() => {const result = state.material!.questions.map((_, index) => index === i ? j : answers[index] ?? null); setAnswers(result); if (session.mode === 'listening') void action('listening_progress', {selections: result}).catch(() => {})}}/>{option}</label>)}{state.results && <div className="studio-answer"><strong>{t(state.results[i].correct ? 'studio.correct' : 'studio.tryAgain')}</strong><p>{q.explanation}</p>{q.evidence && <blockquote>{q.evidence}</blockquote>}</div>}</fieldset>)}{!state.results && <button className="btn-primary" disabled={busy || !active || state.material.questions.some((_, i) => answers[i] == null)} onClick={() => void submit('answers', {answers})}>{t('studio.check')}</button>}</section>
      </>}
      {session.mode === 'speaking' && active && settings.data && <Suspense fallback={<p>{t('common.loading')}</p>}><LivePractice courseId={courseId} sessionId={session.id} chain={settings.data.live} onRunning={setLiveRunning} onTranscript={saveTranscript}/></Suspense>}
      {(session.mode === 'chat' || session.mode === 'speaking') && <div ref={messagesElement} onScroll={e => {const el=e.currentTarget; followMessages.current=el.scrollHeight-el.scrollTop-el.clientHeight<50}} className="studio-messages" tabIndex={0} role="log" aria-label={t('studio.transcript')}>{state.messages.length === 0 && <p>{t('studio.conversationHint')}</p>}{state.messages.map((m, i) => <article key={i} className={m.role === 'user' ? 'is-user' : ''}><small>{t(m.role === 'user' ? 'studio.you' : 'studio.partner')}</small><p>{m.text}</p>{m.notes?.map((note,j) => <aside key={j} className={`language-note note-${note.kind}`}><strong>{({minor:'?',major:'??',good:'!',excellent:'!!'} as Record<string,string>)[note.kind]} {t(`journey.${note.kind}`)}</strong><blockquote>{note.quote}</blockquote><p>{note.explanation}</p>{note.suggestion && <p>{note.suggestion}</p>}</aside>)}{m.correction && <details><summary>{t('studio.correction')}</summary><p>{m.correction}</p></details>}</article>)}</div>}
      {(session.mode === 'writing' || session.mode === 'chat') && <><label className="studio-editor-label">{t(session.mode === 'writing' ? 'studio.yourWriting' : 'studio.yourMessage')}<textarea className={session.mode === 'writing' ? 'studio-editor' : ''} rows={session.mode === 'writing' ? 14 : 3} maxLength={20000} value={text} disabled={!active || busy} onChange={e => edit(e.target.value)} placeholder={t('studio.writePlaceholder')}/></label><div className="studio-editor-status"><span>{t(saved ? 'studio.saved' : 'studio.draftLocal')}</span><span>{text.trim() ? text.trim().split(/\s+/).length : 0} {t('nav.words')}</span></div>{active && <button className="btn-primary" disabled={busy || !text.trim()} onClick={() => void submit(session.mode === 'chat' ? 'message' : 'evaluate', {text})}>{t(busy ? 'common.loading' : session.mode === 'chat' ? 'studio.send' : 'studio.evaluate')}</button>}</>}
      {state.feedback && <section className="studio-feedback"><p className="notebook-eyebrow">{t('studio.feedback')}</p><h2>{state.feedback.summary}</h2><div className="studio-feedback-columns"><div><h3>{t('studio.strengths')}</h3><ul>{state.feedback.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div><div><h3>{t('studio.improvements')}</h3><ul>{state.feedback.improvements.map((x, i) => <li key={i}>{x}</li>)}</ul></div></div>{state.feedback.revision && <details><summary>{t('studio.suggestedRevision')}</summary><p className="studio-passage">{state.feedback.revision}</p></details>}<small>{t('studio.feedbackNotice')}</small></section>}
      {state.versions.length > 0 && <details><summary>{t('studio.versions')} ({state.versions.length})</summary>{state.versions.map((v, i) => <details key={i}><summary>{i + 1}</summary><p className="studio-passage">{v.text}</p><p>{v.feedback.summary}</p></details>)}</details>}
      {state.hint && <aside className="studio-hint">{state.hint}</aside>}
    </div>
    <div className="studio-actions">{active && <><button className="btn-secondary" disabled={busy || liveRunning} onClick={() => void submit('hint')}>{t('studio.hint')}</button>{['chat', 'speaking'].includes(session.mode) && <button className="btn-secondary" disabled={busy || liveRunning || !state.messages.length} onClick={() => void submit('evaluate')}>{t('studio.evaluate')}</button>}<button className="btn-secondary" disabled={busy || liveRunning || pendingCount > 0} onClick={() => void submit('finish')}>{t('studio.finish')}</button></>}</div>
    <section className="studio-carry"><h2>{t('studio.continueWith')}</h2><p>{t('studio.optional')}</p><div className="studio-actions">{(['chat', 'speaking', 'writing'] as const).filter(x => x !== session.mode).map(mode => <button className="btn-secondary" key={mode} disabled={busy || liveRunning} onClick={() => void carry(mode)}>{t(`studio.modes.${mode}`)}</button>)}</div></section>
    {active && settings.data && <p className="studio-model">{t('studio.selectedModel')} · {settings.data[session.mode === 'speaking' ? 'live' : 'text'].models[0]} · <Link to="/settings">{t('studio.settings')}</Link></p>}
  </div>
}

