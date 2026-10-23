import { TransientNotice } from '../components/TransientNotice'
import { useTransientPractice } from '../hooks/useTransientPractice'
import { StudioInputChoice } from '../components/StudioInputChoice'
import { ReadingSelect } from '../components/ReadingSelect'
import '../reading.css'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { practiceApi, backendUrl, practicePath, hasLivePractice } from '../api/practice'
import { useLanguageId } from '../hooks/useCurrentCourse'

export function SoundPracticePage({mode}: {mode: 'shadowing' | 'pronunciation'}) {
  const {courseSlug, sessionId} = useParams()
  return <SoundSession key={`${courseSlug}:${mode}:${sessionId ?? 'new'}`} mode={mode}/>
}

function SoundSession({mode}: {mode: 'shadowing' | 'pronunciation'}) {
  const {t} = useTranslation()
  const id = useLanguageId()
  const {courseSlug, sessionId} = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const base = `/languages/${courseSlug}/study`
  useTransientPractice(id, sessionId ? Number(sessionId) : undefined)
  const [text, setText] = useState(params.get('text') ?? '')
  const [entry, setEntry] = useState<'generate' | 'own'>(params.get('text') ? 'own' : 'generate')
  const [level, setLevel] = useState('auto')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [audio, setAudio] = useState('')
  const [loop, setLoop] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [recording, setRecording] = useState(false)
  const [pending, setPending] = useState<Blob | null>(null)
  const [preview, setPreview] = useState('')
  const reference = useRef<HTMLAudioElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mounted = useRef(true)
  const finished = useRef(false)
  const session = useQuery({queryKey: ['practice', id, sessionId], queryFn: () => practiceApi.get(id, Number(sessionId)), enabled: !!sessionId && hasLivePractice(id, Number(sessionId))})
  const recordingPath = `${practicePath(id)}/${sessionId}/recordings`
  const takes = useQuery({queryKey: ['recordings', id, sessionId], queryFn: () => api.get<{id: number; created_at: string}[]>(recordingPath), enabled: !!sessionId && mode === 'pronunciation'})
  useEffect(() => {mounted.current = true; return () => {mounted.current = false; if (stopTimer.current) clearTimeout(stopTimer.current); if (recorder.current?.state === 'recording') recorder.current.stop(); stream.current?.getTracks().forEach(t => t.stop())}}, [])
  useEffect(() => () => {if (audio) URL.revokeObjectURL(audio)}, [audio])
  useEffect(() => () => {if (preview) URL.revokeObjectURL(preview)}, [preview])
  async function start() {
    setBusy(true); setError(false)
    try {
      const result = await practiceApi.create(id, {mode, level, source: 'free', material: entry === 'own' ? text : ''})
      navigate(`${base}/${mode}/${result.id}`)
    } catch {setError(true)} finally {setBusy(false)}
  }
  async function prepare() {
    if (!session.data) return
    setBusy(true); setError(false)
    try {
      if (!session.data.state.material) await practiceApi.action(id, session.data, 'generate')
      await session.refetch()
      const result = await fetch(`${backendUrl}${practicePath(id)}/${sessionId}/audio`, {method: 'POST'})
      if (!result.ok) throw new Error('audio')
      setAudio(URL.createObjectURL(await result.blob()))
      await session.refetch()
    } catch {setError(true)} finally {setBusy(false)}
  }
  async function record() {
    setError(false); setBusy(true)
    reference.current?.pause()
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('unsupported')
      const input = await navigator.mediaDevices.getUserMedia({audio: true})
      if (!mounted.current) {input.getTracks().forEach(t => t.stop()); return}
      stream.current = input
      const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(m => MediaRecorder.isTypeSupported(m))
      if (!mime) throw new Error('unsupported')
      const capture = new MediaRecorder(input, {mimeType: mime})
      recorder.current = capture
      const chunks: Blob[] = []
      capture.ondataavailable = e => {if (e.data.size) chunks.push(e.data)}
      capture.onstop = () => {
        input.getTracks().forEach(t => t.stop())
        if (stopTimer.current) clearTimeout(stopTimer.current)
        if (!mounted.current) return
        const blob = new Blob(chunks, {type: capture.mimeType})
        setRecording(false)
        if (blob.size > 5_000_000 || !blob.size) {setError(true); return}
        setPending(blob); setPreview(URL.createObjectURL(blob))
      }
      capture.onerror = () => {input.getTracks().forEach(t => t.stop()); if (mounted.current) {setRecording(false); setError(true)}}
      capture.start(); setRecording(true)
      stopTimer.current = setTimeout(() => {if (capture.state === 'recording') capture.stop()}, 60_000)
    } catch {stream.current?.getTracks().forEach(t => t.stop()); setError(true)} finally {if (mounted.current) setBusy(false)}
  }
  async function save() {
    if (!pending) return
    setBusy(true); setError(false)
    try {
      const response = await fetch(`${backendUrl}${recordingPath}`, {method: 'POST', headers: {'Content-Type': pending.type}, body: pending})
      if (!response.ok) throw new Error('save')
      setPending(null); setPreview(''); await takes.refetch()
    } catch {setError(true)} finally {setBusy(false)}
  }
  async function remove(takeId: number) {
    setBusy(true); setError(false)
    try {await api.delete(`${recordingPath}/${takeId}`); await takes.refetch()}
    catch {setError(true)} finally {setBusy(false)}
  }
  if (sessionId && !hasLivePractice(id, Number(sessionId))) return <Navigate to={`${base}/${mode}`} replace/>
  return <div className={`learning-path studio-sound ${!sessionId ? 'studio-sound-setup' : ''}`}><TransientNotice active={!!session.data && session.data.status === 'active'} allowLeave={() => finished.current}/><Link className="studio-back" to={base}>← {t('desk.study')}</Link><header><p className="notebook-eyebrow">{t('studio.sound')}</p><h1 className="desk-title">{t(`studio.modes.${mode}`)}</h1><p className="notebook-description">{t(`studio.descriptions.${mode}`)}</p></header>
    {(error || session.isError || takes.isError || (session.data && session.data.mode !== mode)) && <p className="studio-error" role="alert">{t('path.soundError')}</p>}
    {!sessionId ? <><StudioInputChoice value={entry} onChange={setEntry} disabled={busy}/><div className="studio-paper"><fieldset className="studio-setup-fields" disabled={busy}>{entry === 'own' ? <label className="reading-own-paper"><span className="reading-own-heading">{t('path.soundText')}</span><textarea className="reading-own-text" rows={5} maxLength={3000} value={text} onChange={e => setText(e.target.value)}/></label> : <div className="studio-menu-grid"><ReadingSelect label={t('studio.level')} value={level} onChange={setLevel} options={['auto','A1','A2','B1','B2','C1','C2'].map(value => ({value,label:value === 'auto' ? t('journey.auto') : value}))}/></div>}<button className="btn-primary" disabled={busy || (entry === 'own' && !text.trim())} onClick={() => void start()}>{t(busy ? 'common.loading' : 'studio.start')}</button></fieldset></div></> : session.isLoading ? <p>{t('common.loading')}</p> : session.data && session.data.mode === mode && <>
      <section className="studio-paper"><p>{t(mode === 'shadowing' ? 'path.shadowingHint' : 'path.pronunciationHint')}</p>
        <blockquote>{session.data.state.material?.passage || session.data.state.input_material}</blockquote>
        <button className="btn-primary" disabled={busy || recording} onClick={() => void prepare()}>{t(busy ? 'common.loading' : 'studio.prepareAudio')}</button>
        {audio && <><audio ref={reference} controls src={audio} loop={loop} onLoadedMetadata={() => {if (reference.current) reference.current.playbackRate = speed}}/><div className="path-actions"><ReadingSelect label={t('studio.speed')} value={String(speed)} options={[.6,.75,1].map(value => ({value:String(value),label:`${value}×`}))} onChange={value => {setSpeed(Number(value)); if (reference.current) reference.current.playbackRate = Number(value)}}/><label><input type="checkbox" checked={loop} onChange={e => setLoop(e.target.checked)}/>{t('path.loop')}</label></div></>}
      </section>
      {mode === 'pronunciation' && <section className="studio-paper"><h2>{t('path.yourVoice')}</h2><p>{t('path.recordHint')}</p>
        {session.data.status === 'active' && <div className="path-actions"><button className="btn-primary" disabled={busy || !!pending || (takes.data?.length ?? 0) >= 5} onClick={() => recording ? recorder.current?.stop() : void record()}>{t(recording ? 'path.stop' : 'path.record')}</button><span role="status">{recording && t('path.recording')}</span></div>}
        {preview && <div className="sound-take"><audio controls src={preview}/><button className="btn-secondary" disabled={busy} onClick={() => void save()}>{t('path.addTake')}</button><button className="btn-ghost" disabled={busy} onClick={() => {setPending(null); setPreview('')}}>{t('common.delete')}</button></div>}
        {takes.data?.map((take, index) => <div className="sound-take" key={take.id}><span>{t('path.take', {n: (takes.data?.length ?? 0) - index})}</span><audio controls src={`${backendUrl}${recordingPath}/${take.id}`}/><button className="btn-ghost" disabled={busy} onClick={() => void remove(take.id)}>{t('common.delete')}</button></div>)}
      </section>}
      <div className="path-actions"><button className="btn-secondary" disabled={busy || recording} onClick={async () => {setBusy(true); try {const nextMode = mode === 'shadowing' ? 'pronunciation' : 'shadowing'; const next = await practiceApi.create(id, {mode: nextMode, source: 'free', level: session.data!.state.level, material: session.data!.state.material?.passage ?? session.data!.state.input_material}); navigate(`${base}/${nextMode}/${next.id}`)} catch {setError(true)} finally {setBusy(false)}}}>{t(`studio.modes.${mode === 'shadowing' ? 'pronunciation' : 'shadowing'}`)} ↗</button>
        {session.data.status === 'active' && <button className="btn-ghost" disabled={busy || recording || !!pending} onClick={async () => {setBusy(true); try {await practiceApi.action(id, session.data!, 'finish'); finished.current = true; navigate(base, {replace: true})} catch {setError(true)} finally {setBusy(false)}}}>{t('studio.finish')}</button>}
      </div>
    </>}
  </div>
}
