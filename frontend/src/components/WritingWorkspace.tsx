import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { aiSettingsApi } from '../api/aiModels'
import { ApiError } from '../api/client'
import { discardUnopenedPractice, practiceApi, type PracticeSession } from '../api/practice'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { PracticeFinishDialog } from './PracticeFinishDialog'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { WritingWorkshop } from './WritingWorkshop'

type WritingAction = 'draft' | 'generate' | 'hint' | 'evaluate' | 'finish' | 'archive_finish'

/** A writing in progress or in the archive: saves the draft while typing and runs the steps one after another. */
export function WritingWorkspace({initial, courseId, preparationError}: {initial: PracticeSession; courseId: number; preparationError?: string}) {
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
  const chain = useRef(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const active = session.status === 'active'
  const settings = useQuery({queryKey: ['ai-settings'], queryFn: aiSettingsApi.read, enabled:active})
  const [finishOpen, setFinishOpen] = useState(false)
  const hasHistory = session.state.saved_to_history
  const historyUrl = `${base}/study/writing/history${location.search}`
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
    }
  }
  function action(name: WritingAction, extra: object = {}): Promise<void> {
    const operation = chain.current.then(async () => {
      setBusy(name !== 'draft'); setError('')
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
  async function submit(name: WritingAction, extra: object = {}, requestId = crypto.randomUUID()) {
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
      markSaved()
    } catch { /* error already visible; local draft preserved */ }
  }
  async function carry(mode: 'chat' | 'speaking') {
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
  return <div className="studio-workspace writing-workspace" data-study-mode="writing">
    <div className="studio-topline">
      <StudyBackControl to={hasHistory ? historyUrl : `${base}/study`}/>
      <div className="studio-session-meta">
        {state.level && <span className="session-status notebook-entry-chip">{state.level}</span>}
        <span className="session-status" data-active={active}>{t(active ? 'studio.active' : 'studio.completed')}</span>
      </div>
    </div>
    <header className="studio-session-heading">
      <p>{t('studio.modes.writing')}</p>
      <h1 className="desk-title session-title" lang={state.assignment?.title || state.material?.title ? target : undefined} dir="auto">{state.history_title || state.assignment?.title || state.material?.title || state.topic || t('studio.blankPage')}</h1>
      {state.words.length > 0 && <div className="studio-vocabulary">{state.words.map((w, i) => <span key={i}>{w}</span>)}</div>}
    </header>
    {session.id < 0 && <TransientNotice active={active} allowLeave={() => current.current.status === 'completed'}/>}
    {error && !finishOpen && <div className="studio-error" role="alert">{error} {canRetry && <button className="btn-secondary" disabled={busy} onClick={() => retry.current?.()}>{t('insights.retry')}</button>} <Link to="/settings">{t('studio.settings')}</Link></div>}
    {finishOpen && <PracticeFinishDialog busy={busy} error={error} onClose={()=>setFinishOpen(false)}
      onFinish={archive=>void submit(archive ? 'archive_finish' : 'finish', {text})}/>}
    <div className="studio-paper">
      <WritingWorkshop session={session} text={text} busy={busy} saved={saved} target={target}
        onEdit={edit} onEvaluate={()=>void submit('evaluate',{text})} onGenerate={()=>void submit('generate')} onHint={()=>void submit('hint')}/>
    </div>
    <div className="studio-actions">{active && <button className="btn-secondary" disabled={busy} onClick={() => {if (session.id < 0) {setError(''); setFinishOpen(true)} else void submit('finish')}}>{t('studio.finish')}</button>}</div>
    <section className="studio-carry"><h2>{t('studio.continueWith')}</h2><p>{t('studio.optional')}</p><div className="studio-actions">{(['chat', 'speaking'] as const).map(mode => <button className="btn-secondary" key={mode} disabled={busy} onClick={() => void carry(mode)}>{t(`studio.modes.${mode}`)}</button>)}</div></section>
    {active && settings.data && <p className="studio-model">{t('studio.selectedModel')} · {state.active_model || settings.data.text.models[0]} · <Link to="/settings">{t('studio.settings')}</Link></p>}
  </div>
}
