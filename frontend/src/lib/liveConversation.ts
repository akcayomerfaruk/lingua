import type { LiveServerMessage, Session } from '@google/genai'
import { PLAYBACK_RATES, claimPlayback, releasePlayback } from './playback'
import { SpeechActivityMeter } from './speechActivity'

type VoicePhase =
  | 'idle'
  | 'connecting'
  | 'reconnecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'paused'
  | 'stopping'
  | 'error'
export interface SpeechSegment {
  id: string
  sequence: number
  role: 'user' | 'assistant'
  text: string
  message_revision: number
  transcript_status: 'final' | 'partial'
  interrupted: boolean
  created_at: string
  model: string
}
export interface LiveToken {
  token: string
  model: string
  has_history: boolean
  config: { systemInstruction: { parts: { text: string }[] } }
}
export interface VoiceState {
  phase: VoicePhase
  muted: boolean
  level: number
  model: string
  error?: string
}
interface Options {
  nextSequence: number
  token: () => Promise<LiveToken>
  onState: (state: VoiceState) => void
  onSegment: (segment: SpeechSegment) => void
  onPartial: (segments: SpeechSegment[]) => void
}

/** Owns microphone, socket, transcript buffers and playback clock together. */
export class LiveConversation {
  private generation = 0
  private connection: Session | null = null
  private media: MediaStream | null = null
  private audio: AudioContext | null = null
  private output: GainNode | null = null
  private playbackRate = 1
  private turnRate: number | null = null
  private outputMuted = false
  private capture: AudioWorkletNode | null = null
  private nodes: AudioBufferSourceNode[] = []
  private nextTime = 0
  private sequence: number
  private buffers: Partial<Record<'user' | 'assistant', SpeechSegment>> = {}
  private lastOutput: SpeechSegment | null = null
  private muted = false
  private suppress = false
  private closing = false
  private resumeHandle: string | undefined
  private reconnects = 0
  private inputDrain: (() => void) | null = null
  private pendingAudio: number[] = []
  private speechActivity = new SpeechActivityMeter()
  private setupTimer: ReturnType<typeof setTimeout> | null = null
  private stableTimer: ReturnType<typeof setTimeout> | null = null
  private view: VoiceState = { phase: 'idle', muted: false, level: 0, model: '' }
  private inputHasFinishMarker = false
  private replySequence: number | null = null
  private options: Options
  constructor(options: Options) {
    this.options = options
    this.sequence = options.nextSequence
  }
  get estimatedSpeechDurationMs() {
    return this.speechActivity.durationMs
  }
  setPlaybackRate(rate: number) {
    if (PLAYBACK_RATES.some((value) => value === rate)) this.playbackRate = rate
  }
  muteOutput(muted: boolean) {
    this.outputMuted = muted
    if (this.output) this.output.gain.value = muted ? 0 : 1
  }
  private state(patch: Partial<VoiceState>) {
    this.view = { ...this.view, ...patch }
    this.options.onState(this.view)
  }
  private partial() {
    this.options.onPartial(Object.values(this.buffers).sort((a, b) => a.sequence - b.sequence))
  }
  private finish(role: 'user' | 'assistant', status: 'final' | 'partial') {
    const value = this.buffers[role]
    if (!value) return
    delete this.buffers[role]
    if (role === 'user') this.inputHasFinishMarker = false
    if (value.text.trim()) {
      const segment = { ...value, transcript_status: status }
      this.options.onSegment(segment)
      if (role === 'assistant') this.lastOutput = segment
    }
    this.partial()
  }
  private append(role: 'user' | 'assistant', text: string, finished = false) {
    if (text) {
      const previous = this.buffers[role]
      this.buffers[role] = previous
        ? {
            ...previous,
            text: previous.text + text,
            interrupted: previous.interrupted || (role === 'assistant' && this.suppress),
          }
        : {
            id: crypto.randomUUID(),
            sequence: this.sequence++,
            role,
            text,
            message_revision: 1,
            transcript_status: 'partial',
            interrupted: role === 'assistant' && this.suppress,
            created_at: new Date().toISOString(),
            model: this.view.model,
          }
      this.partial()
    }
    if (finished) {
      this.finish(role, 'final')
      if (role === 'user') this.inputDrain?.()
    }
  }
  interrupt() {
    const interrupted = this.nodes.length > 0 || !!this.buffers.assistant
    this.suppress = true
    for (const node of this.nodes) {
      node.onended = null
      try {
        node.stop()
      } catch {
        /* Ended. */
      }
      node.disconnect()
    }
    this.nodes = []
    this.nextTime = this.audio?.currentTime ?? 0
    this.turnRate = null
    releasePlayback(this)
    if (this.buffers.assistant)
      this.buffers.assistant = { ...this.buffers.assistant, interrupted: true }
    else if (interrupted && this.lastOutput && !this.lastOutput.interrupted) {
      this.lastOutput = {
        ...this.lastOutput,
        interrupted: true,
        message_revision: this.lastOutput.message_revision + 1,
      }
      this.options.onSegment(this.lastOutput)
    }
    this.partial()
    if (!this.closing) this.state({ phase: this.muted ? 'paused' : 'listening' })
  }
  private release() {
    ++this.generation
    if (this.setupTimer) clearTimeout(this.setupTimer)
    this.setupTimer = null
    if (this.stableTimer) clearTimeout(this.stableTimer)
    this.stableTimer = null
    this.inputDrain?.()
    this.inputDrain = null
    if (this.capture) {
      this.capture.port.onmessage = null
      this.capture.disconnect()
      this.capture = null
    }
    this.media?.getTracks().forEach((track) => {
      track.onended = null
      track.stop()
    })
    this.media = null
    const connection = this.connection
    this.connection = null
    try {
      connection?.close()
    } catch {
      /* Closed. */
    }
    for (const node of this.nodes) {
      node.onended = null
      try {
        node.stop()
      } catch {
        /* Ended. */
      }
      node.disconnect()
    }
    this.nodes = []
    this.nextTime = 0
    this.pendingAudio = []
    this.speechActivity.endBurst()
    this.turnRate = null
    releasePlayback(this)
    this.output?.disconnect()
    this.output = null
    const audio = this.audio
    this.audio = null
    if (audio) void audio.close().catch(() => {})
    this.state({ level: 0 })
  }
  private fail(code: string) {
    if (this.closing) return
    this.interrupt()
    this.finish('user', 'partial')
    this.finish('assistant', 'partial')
    this.release()
    this.resumeHandle = undefined
    this.state({ phase: 'error', error: code, muted: false })
  }
  dispose() {
    this.closing = true
    this.interrupt()
    this.finish('user', 'partial')
    this.finish('assistant', 'partial')
    this.release()
    this.state({ phase: 'idle', muted: true })
  }
  private sendAudio() {
    if (!this.connection || !this.audio || !this.pendingAudio.length) return
    const bytes = new Uint8Array(this.pendingAudio.length * 2),
      view = new DataView(bytes.buffer)
    this.pendingAudio.forEach((sample, i) =>
      view.setInt16(i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true),
    )
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    this.connection.sendRealtimeInput({
      audio: { data: btoa(binary), mimeType: `audio/pcm;rate=${this.audio.sampleRate}` },
    })
    this.pendingAudio = []
  }
  private receive(message: LiveServerMessage, attempt: number) {
    if (attempt !== this.generation) return
    if (message.sessionResumptionUpdate?.resumable && message.sessionResumptionUpdate.newHandle)
      this.resumeHandle = message.sessionResumptionUpdate.newHandle
    const shouldReconnect = !!message.goAway && !this.closing
    const content = message.serverContent
    if (!content) {
      if (shouldReconnect) void this.reconnect()
      return
    }
    const input = content.inputTranscription,
      output = content.outputTranscription
    if (content.interrupted) this.suppress = true
    if (input && typeof input.finished === 'boolean') this.inputHasFinishMarker = true
    if (input) this.append('user', input.text ?? '', !!input.finished)
    if (
      (output?.text || content.modelTurn?.parts?.some((p) => p.inlineData)) &&
      this.replySequence === null
    )
      this.replySequence = this.sequence
    if (output) this.append('assistant', output.text ?? '', !!output.finished)
    if (input?.finished && !this.muted && !this.closing && !this.nodes.length)
      this.state({ phase: 'thinking' })
    if (content.interrupted) {
      this.interrupt()
      this.finish('assistant', 'partial')
    }
    for (const part of content.modelTurn?.parts ?? []) {
      if (!part.inlineData?.data || this.suppress || this.closing || !this.audio) continue
      const binary = atob(part.inlineData.data),
        bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
      if (bytes.length % 2) continue
      const pcm = new DataView(bytes.buffer),
        audio = this.audio,
        buffer = audio.createBuffer(1, bytes.length / 2, 24000),
        samples = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768
      claimPlayback(this, () => this.interrupt())
      this.turnRate ??= this.playbackRate
      const node = audio.createBufferSource()
      node.buffer = buffer
      node.playbackRate.value = this.turnRate
      node.connect(this.output ?? audio.destination)
      this.nextTime = Math.max(audio.currentTime, this.nextTime)
      node.start(this.nextTime)
      this.nextTime += buffer.duration / this.turnRate
      this.nodes.push(node)
      this.state({ phase: 'speaking' })
      node.onended = () => {
        node.disconnect()
        this.nodes = this.nodes.filter((n) => n !== node)
        if (!this.nodes.length) {
          if (this.turnRate === null) releasePlayback(this)
          if (!this.closing) this.state({ phase: this.muted ? 'paused' : 'listening' })
        }
      }
    }
    if (content.turnComplete) {
      // Recognition completion is independent of model turn completion.
      // Older models omit finished; only seal an earlier user segment, never a new overlapping utterance.
      const user = this.buffers.user
      if (
        user &&
        !this.inputHasFinishMarker &&
        this.replySequence !== null &&
        user.sequence < this.replySequence
      )
        this.finish('user', 'final')
      this.finish('assistant', content.interrupted ? 'partial' : 'final')
      this.suppress = this.closing
      this.replySequence = null
      this.turnRate = null
      if (!this.nodes.length) {
        releasePlayback(this)
        if (!this.closing) this.state({ phase: this.muted ? 'paused' : 'listening' })
      }
    }
    if (content.waitingForInput && !this.nodes.length && !this.closing)
      this.state({ phase: this.muted ? 'paused' : 'listening' })
    if (shouldReconnect) void this.reconnect()
  }
  async start(reconnecting = false, stayMuted = false) {
    if (['connecting', 'reconnecting', 'stopping'].includes(this.view.phase) && !reconnecting)
      return
    if (this.connection) {
      this.resume()
      return
    }
    this.closing = false
    this.muted = stayMuted
    this.suppress = stayMuted
    this.nextTime = 0
    this.lastOutput = null
    this.replySequence = null
    if (!reconnecting) this.reconnects = 0
    const attempt = ++this.generation
    this.state({
      phase: reconnecting ? 'reconnecting' : 'connecting',
      muted: stayMuted,
      error: undefined,
    })
    this.setupTimer = setTimeout(() => {
      if (attempt === this.generation) this.fail('connection_timeout')
    }, 30000)
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (attempt !== this.generation) {
        media.getTracks().forEach((track) => track.stop())
        return
      }
      this.media = media
      media.getTracks().forEach((track) => {
        track.enabled = !stayMuted
        track.onended = () => this.fail('microphone_lost')
      })
      const audio = new AudioContext({ sampleRate: 16000 })
      this.audio = audio
      this.output = audio.createGain()
      this.output.gain.value = this.outputMuted ? 0 : 1
      this.output.connect(audio.destination)
      await audio.resume()
      await audio.audioWorklet.addModule('/pcm-capture.js')
      // By far the largest file of the app, so it waits until someone wants to talk.
      const { GoogleGenAI, Modality } = await import('@google/genai')
      if (attempt !== this.generation) return
      const token = await this.options.token()
      if (attempt !== this.generation) return
      if (this.view.model && this.view.model !== token.model) this.resumeHandle = undefined
      this.state({ model: token.model })
      const client = new GoogleGenAI({ apiKey: token.token, httpOptions: { apiVersion: 'v1beta' } })
      const connection = await client.live.connect({
        model: token.model,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: token.config.systemInstruction,
          sessionResumption: { handle: this.resumeHandle },
          contextWindowCompression: { slidingWindow: {} },
        },
        callbacks: {
          onmessage: (message) => {
            try {
              this.receive(message, attempt)
            } catch {
              if (attempt === this.generation) this.fail('invalid_audio')
            }
          },
          onerror: () => {
            if (attempt === this.generation && !this.closing) {
              if (this.connection) void this.reconnect()
              else this.fail('connection_error')
            }
          },
          onclose: () => {
            if (attempt === this.generation && !this.closing) {
              if (this.connection) void this.reconnect()
              else this.fail('connection_closed')
            }
          },
        },
      })
      if (attempt !== this.generation) {
        connection.close()
        return
      }
      this.connection = connection
      if (this.setupTimer) clearTimeout(this.setupTimer)
      this.setupTimer = null
      this.stableTimer = setTimeout(() => {
        this.reconnects = 0
      }, 10000)
      const capture = new AudioWorkletNode(audio, 'pcm-capture')
      this.capture = capture
      const source = audio.createMediaStreamSource(media)
      source.connect(capture)
      const silent = audio.createGain()
      silent.gain.value = 0
      capture.connect(silent)
      silent.connect(audio.destination)
      capture.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (attempt !== this.generation || this.muted || this.closing) return
        let peak = 0,
          power = 0
        for (const value of event.data) {
          peak = Math.max(peak, Math.abs(value))
          power += value * value
        }
        if (event.data.length)
          this.speechActivity.addFrame(
            Math.sqrt(power / event.data.length),
            (1000 * event.data.length) / audio.sampleRate,
            this.nodes.length > 0,
          )
        this.pendingAudio.push(...event.data)
        if (this.pendingAudio.length < audio.sampleRate / 10) return
        this.state({ level: Math.min(1, peak * 5) })
        try {
          this.sendAudio()
        } catch {
          this.fail('connection_error')
        }
      }
      if (!this.resumeHandle && !stayMuted)
        connection.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: token.has_history
                    ? 'Continue our conversation from the previous context. Do not restart greetings.'
                    : 'Start with a short natural greeting in the target language.',
                },
              ],
            },
          ],
          turnComplete: true,
        })
      this.state({ phase: stayMuted ? 'paused' : this.nodes.length ? 'speaking' : 'listening' })
    } catch (cause) {
      if (attempt === this.generation) {
        const code =
          cause && typeof cause === 'object' && 'code' in cause && typeof cause.code === 'string'
            ? cause.code
            : undefined
        this.fail(
          cause instanceof DOMException && cause.name === 'NotAllowedError'
            ? 'microphone_denied'
            : (code ?? 'connection_error'),
        )
      }
    }
  }
  pause() {
    if (!this.connection) return
    try {
      this.sendAudio()
      this.connection.sendRealtimeInput({ audioStreamEnd: true })
    } catch {
      this.fail('connection_error')
      return
    }
    this.muted = true
    this.speechActivity.endBurst()
    this.media?.getTracks().forEach((track) => {
      track.enabled = false
    })
    this.state({ phase: this.nodes.length ? 'speaking' : 'paused', muted: true, level: 0 })
  }
  resume() {
    if (!this.connection) return
    this.muted = false
    this.suppress = false
    this.media?.getTracks().forEach((track) => {
      track.enabled = true
    })
    this.state({ phase: 'listening', muted: false })
  }
  async stop() {
    if (this.closing) return
    this.closing = true
    this.interrupt()
    this.state({ phase: 'stopping' })
    this.media?.getTracks().forEach((track) => {
      track.enabled = false
    })
    const connection = this.connection
    if (connection)
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1500)
        this.inputDrain = () => {
          clearTimeout(timer)
          resolve()
        }
        try {
          this.sendAudio()
          connection.sendRealtimeInput({ audioStreamEnd: true })
        } catch {
          this.inputDrain()
        }
      })
    this.inputDrain = null
    this.interrupt()
    this.finish('user', 'partial')
    this.finish('assistant', 'partial')
    this.release()
    this.state({ phase: 'idle', muted: false })
    this.closing = false
  }
  private async reconnect() {
    if (this.closing || this.view.phase === 'reconnecting') return
    const paused = this.muted
    if (++this.reconnects > 2) {
      this.fail('connection_closed')
      return
    }
    await this.stop()
    await this.start(true, paused)
  }
}
