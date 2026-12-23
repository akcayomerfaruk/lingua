export type CaptureState = {
  phase: 'idle' | 'requesting' | 'recording' | 'stopping'
  seconds: number
}

/** One explicit recording with bounded permission, capture and stop lifetimes. */
export class SoundRecorder {
  private callbacks: {
    state: (s: CaptureState) => void
    complete: (b: Blob) => void
    error: (code: string) => void
  }
  private generation = 0
  private stream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private permissionTimer: ReturnType<typeof setTimeout> | null = null
  private stopTimer: ReturnType<typeof setTimeout> | null = null
  private phase: CaptureState['phase'] = 'idle'
  constructor(callbacks: {
    state: (s: CaptureState) => void
    complete: (b: Blob) => void
    error: (code: string) => void
  }) {
    this.callbacks = callbacks
  }
  private state(phase: CaptureState['phase'], seconds = 0) {
    this.phase = phase
    this.callbacks.state({ phase, seconds })
  }
  private release() {
    if (this.timer) clearInterval(this.timer)
    if (this.permissionTimer) clearTimeout(this.permissionTimer)
    if (this.stopTimer) clearTimeout(this.stopTimer)
    this.timer = this.permissionTimer = this.stopTimer = null
    this.stream?.getTracks().forEach((track) => {
      track.onended = null
      track.stop()
    })
    this.stream = null
  }
  cancel() {
    this.generation++
    this.release()
    const recorder = this.recorder
    this.recorder = null
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null
      recorder.ondataavailable = null
      recorder.onerror = null
      recorder.stop()
    }
    this.state('idle')
  }
  async start() {
    if (this.phase !== 'idle') return
    const generation = ++this.generation
    this.state('requesting')
    const fail = (code: string) => {
      if (generation !== this.generation) return
      this.cancel()
      this.callbacks.error(code)
    }
    this.permissionTimer = setTimeout(() => fail('permission_timeout'), 30000)
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
        throw new Error('unsupported')
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (generation !== this.generation) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      if (this.permissionTimer) clearTimeout(this.permissionTimer)
      this.stream = stream
      const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) =>
        MediaRecorder.isTypeSupported(m),
      )
      if (!mime) throw new Error('unsupported')
      const recorder = new MediaRecorder(stream, { mimeType: mime }),
        chunks: Blob[] = []
      this.recorder = recorder
      let bytes = 0
      recorder.ondataavailable = (event) => {
        if (generation === this.generation && event.data.size) {
          chunks.push(event.data)
          bytes += event.data.size
          if (bytes > 5_000_000) fail('invalid_audio')
        }
      }
      recorder.onerror = () => fail('recording_failed')
      recorder.onstop = () => {
        if (generation !== this.generation) return
        this.release()
        this.recorder = null
        this.state('idle')
        const blob = new Blob(chunks, { type: recorder.mimeType })
        if (!blob.size || blob.size > 5_000_000) {
          this.callbacks.error('invalid_audio')
          return
        }
        this.callbacks.complete(blob)
      }
      stream.getTracks().forEach((track) => {
        track.onended = () => {
          this.callbacks.error('device_lost')
          this.stop()
        }
      })
      recorder.start(250)
      this.state('recording')
      const started = performance.now()
      this.timer = setInterval(() => {
        const seconds = Math.min(60, Math.floor((performance.now() - started) / 1000))
        this.state('recording', seconds)
        if (seconds >= 60) this.stop()
      }, 250)
    } catch (cause) {
      const name = cause instanceof Error ? cause.name : ''
      fail(
        name === 'NotAllowedError'
          ? 'microphone_denied'
          : name === 'NotFoundError'
            ? 'microphone_missing'
            : cause instanceof Error && cause.message === 'unsupported'
              ? 'unsupported'
              : 'recording_failed',
      )
    }
  }
  stop() {
    if (this.phase !== 'recording') return
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.state('stopping')
    this.stopTimer = setTimeout(() => {
      this.cancel()
      this.callbacks.error('recording_failed')
    }, 2500)
    this.recorder?.stop()
  }
}
