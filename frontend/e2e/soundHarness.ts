import type { Page } from '@playwright/test'

/** Synthetic microphone and valid WAV bytes. No real device is opened. */
export async function installSoundHarness(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    w.soundTracks = []
    w.soundPermission = 'allow'
    w.soundResolve = null
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          if (w.soundPermission === 'deny') throw new DOMException('Denied', 'NotAllowedError')
          const track = {
            stopped: false,
            onended: null,
            stop() {
              this.stopped = true
            },
          }
          const stream = { getTracks: () => [track] }
          if (w.soundPermission === 'wait')
            await new Promise((resolve) => {
              w.soundResolve = resolve
            })
          ;(w.soundTracks as unknown[]).push(track)
          return stream
        },
      },
    })
    const wav = () => {
      const length = 24000,
        bytes = new Uint8Array(44 + length * 2),
        view = new DataView(bytes.buffer)
      const string = (offset: number, value: string) => {
        for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i)
      }
      string(0, 'RIFF')
      view.setUint32(4, 36 + length * 2, true)
      string(8, 'WAVE')
      string(12, 'fmt ')
      view.setUint32(16, 16, true)
      view.setUint16(20, 1, true)
      view.setUint16(22, 1, true)
      view.setUint32(24, 24000, true)
      view.setUint32(28, 48000, true)
      view.setUint16(32, 2, true)
      view.setUint16(34, 16, true)
      string(36, 'data')
      view.setUint32(40, length * 2, true)
      for (let i = 0; i < length; i++)
        view.setInt16(
          44 + i * 2,
          Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / 24000)),
          true,
        )
      return bytes
    }
    w.MediaRecorder = class {
      static isTypeSupported() {
        return true
      }
      state = 'inactive'
      mimeType = 'audio/webm;codecs=opus'
      ondataavailable: ((event: unknown) => void) | null = null
      onstop: (() => void) | null = null
      onerror: (() => void) | null = null
      start() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        queueMicrotask(() => {
          this.ondataavailable?.({ data: new Blob([wav()], { type: this.mimeType }) })
          this.onstop?.()
        })
      }
    }
  })
}
