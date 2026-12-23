const minimumSpeechMs = 120
const maximumPauseMs = 250

/** Estimates voiced microphone time from PCM levels and includes short pauses within a burst. */
export class SpeechActivityMeter {
  private noiseFloor = 0.004
  private totalMs = 0
  private voicedMs = 0
  private pauseMs = 0
  private pendingMs = 0

  get durationMs() {
    return Math.round(this.totalMs)
  }

  addFrame(level: number, durationMs: number, assistantPlaying: boolean) {
    const threshold = Math.max(assistantPlaying ? 0.026 : 0.009, this.noiseFloor * 3)
    if (level < threshold) {
      if (!assistantPlaying)
        this.noiseFloor += (level - this.noiseFloor) * Math.min(1, durationMs / 500)
      this.pauseMs += durationMs
      if (this.pauseMs > maximumPauseMs) this.endBurst()
      return
    }

    this.pendingMs += durationMs + (this.voicedMs ? this.pauseMs : 0)
    this.pauseMs = 0
    this.voicedMs += durationMs
    if (this.voicedMs >= minimumSpeechMs) {
      this.totalMs += this.pendingMs
      this.pendingMs = 0
    }
  }

  endBurst() {
    this.voicedMs = 0
    this.pauseMs = 0
    this.pendingMs = 0
  }
}
