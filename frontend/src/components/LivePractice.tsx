import { useEffect, useRef, useState } from 'react'
import { GoogleGenAI, Modality, type Session, type LiveServerMessage } from '@google/genai'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiError, api } from '../api/client'
import { practicePath, type Chain } from '../api/practice'


export function LivePractice({courseId, sessionId, chain, onTranscript, onRunning}: {courseId: number; sessionId: number; chain: Chain; onTranscript: (text: string, role: 'user' | 'assistant') => void; onRunning: (running: boolean) => void}) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected'>('idle')
  const [error, setError] = useState('')
  const [partial, setPartial] = useState({user: '', assistant: ''})
  const [model, setModel] = useState('')
  const live = useRef<Session | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const context = useRef<AudioContext | null>(null)
  const processor = useRef<AudioWorkletNode | null>(null)
  const playback = useRef<AudioBufferSourceNode[]>([])
  const nextTime = useRef(0)
  const generation = useRef(0)
  const flushTranscript = useRef<(() => void) | null>(null)
  const callbacks = useRef({onTranscript, onRunning})
  useEffect(() => { callbacks.current = {onTranscript, onRunning} }, [onTranscript, onRunning])

  function release() {
    generation.current++
    flushTranscript.current?.(); flushTranscript.current = null
    processor.current?.disconnect(); processor.current = null
    stream.current?.getTracks().forEach(track => track.stop()); stream.current = null
    live.current?.close(); live.current = null
    playback.current.forEach(node => { try { node.stop() } catch { /* already ended */ } }); playback.current = []
    void context.current?.close(); context.current = null
    callbacks.current.onRunning(false)
  }
  useEffect(() => () => release(), []) // resources must close on route change

  async function start() {
    setError(''); setStatus('connecting'); callbacks.current.onRunning(true)
    const attempt = ++generation.current
    try {
      const media = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}})
      if (attempt !== generation.current) { media.getTracks().forEach(track => track.stop()); return }
      stream.current = media
      const audio = new AudioContext({sampleRate: 16000}); context.current = audio
      await audio.resume()
      await audio.audioWorklet.addModule('/pcm-capture.js')
      let connection: Session | null = null
      const candidate = chain.models[0]
      let inputText = '', outputText = ''
      function flush() {
        if (inputText.trim()) callbacks.current.onTranscript(inputText, 'user')
        if (outputText.trim()) callbacks.current.onTranscript(outputText, 'assistant')
        inputText = ''; outputText = ''; setPartial({user: '', assistant: ''})
      }
      flushTranscript.current = flush
      {
        {
          const token = await api.post<{token: string; model: string; config: {systemInstruction: {parts: {text: string}[]}}}>(`${practicePath(courseId)}/${sessionId}/live-token?model=${encodeURIComponent(candidate)}`)
          if (attempt !== generation.current) return
          const client = new GoogleGenAI({apiKey: token.token, httpOptions: {apiVersion: 'v1beta'}})
          connection = await client.live.connect({model: candidate, config: {responseModalities: [Modality.AUDIO], inputAudioTranscription: {}, outputAudioTranscription: {}, systemInstruction: token.config.systemInstruction}, callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (attempt !== generation.current) return
              const content = message.serverContent
              inputText += content?.inputTranscription?.text ?? ''
              outputText += content?.outputTranscription?.text ?? ''
              setPartial({user: inputText, assistant: outputText})
              if (content?.interrupted) { playback.current.forEach(node => { try { node.stop() } catch { /* ended */ } }); playback.current = []; nextTime.current = audio.currentTime }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (!part.inlineData?.data) continue
                const binary = atob(part.inlineData.data)
                const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
                const pcm = new DataView(bytes.buffer)
                const buffer = audio.createBuffer(1, Math.floor(bytes.length / 2), 24000)
                const samples = buffer.getChannelData(0)
                for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768
                const node = audio.createBufferSource(); node.buffer = buffer; node.connect(audio.destination)
                nextTime.current = Math.max(audio.currentTime, nextTime.current)
                node.start(nextTime.current); nextTime.current += buffer.duration
                playback.current.push(node)
                node.onended = () => { playback.current = playback.current.filter(x => x !== node) }
              }
              if (content?.turnComplete) flush()
            },
            onerror: () => { if (attempt === generation.current) { setError(t('studio.liveError')); if (live.current) { release(); setStatus('idle') } } },
            onclose: () => { if (attempt === generation.current && live.current) { flush(); release(); setStatus('idle'); setError(t('studio.liveClosed')) } },
          }})
          setModel(candidate)

        }
      }
      if (!connection || attempt !== generation.current) { connection?.close(); return }
      live.current = connection
      const capture = new AudioWorkletNode(audio, 'pcm-capture'); processor.current = capture
      const source = audio.createMediaStreamSource(media); source.connect(capture)
      const silent = audio.createGain(); silent.gain.value = 0; capture.connect(silent); silent.connect(audio.destination)
      let pending: number[] = []
      capture.port.onmessage = (event: MessageEvent<Float32Array>) => {
        pending.push(...event.data)
        if (pending.length < audio.sampleRate / 10) return
        const pcm = new Uint8Array(pending.length * 2); const view = new DataView(pcm.buffer)
        pending.forEach((sample, i) => view.setInt16(i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true))
        let binary = ''; pcm.forEach(byte => { binary += String.fromCharCode(byte) })
        connection.sendRealtimeInput({audio: {data: btoa(binary), mimeType: `audio/pcm;rate=${audio.sampleRate}`}})
        pending = []
      }
      connection.sendClientContent({turns: [{role: 'user', parts: [{text: 'Start our language practice with a short greeting and one question.'}]}], turnComplete: true})
      setStatus('connected')
    } catch (e) {
      if (attempt === generation.current) { release(); setStatus('idle'); setError(e instanceof ApiError ? t('studio.errors.' + e.code, {defaultValue: t('studio.liveError')}) : t('studio.liveError')) }
    }
  }
  return <section className="studio-live"><div className={`studio-orb ${status === 'connected' ? 'is-listening' : ''}`} aria-hidden="true">◌</div><h2>{t(`studio.live.${status}`)}</h2><p>{t('studio.microphoneNotice')}</p>{model && <small>{model}</small>}<div className="studio-actions">{status === 'idle' ? <button className="btn-primary" onClick={() => void start()}>{t(error ? 'insights.retry' : 'studio.startTalking')}</button> : <button className="btn-secondary" onClick={() => { release(); setStatus('idle') }}>{t('studio.stopTalking')}</button>}</div>{(partial.user || partial.assistant) && <div className="live-transcript">{partial.user && <article><small>{t('studio.you')}</small><p>{partial.user}</p></article>}{partial.assistant && <article><small>{t('studio.partner')}</small><p>{partial.assistant}</p></article>}</div>}{error && <div className="studio-error" role="alert">{error} <Link to="/settings">{t('studio.settings')}</Link></div>}</section>
}
