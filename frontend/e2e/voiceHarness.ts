import type { Page } from '@playwright/test'

/** No physical microphone, credentials or provider network is used. */
export async function installVoiceHarness(page: Page, earlyClose = false) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    w.voiceTracks = []
    w.voiceStarts = []
    w.voiceRates = []
    w.voiceGains = []
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          const track = {
            enabled: true,
            stopped: false,
            onended: null,
            stop() {
              this.stopped = true
            },
          }
          ;(w.voiceTracks as unknown[]).push(track)
          return { getTracks: () => [track] }
        },
      },
    })
    class Audio {
      currentTime = 0
      sampleRate = 16000
      destination = {}
      audioWorklet = { addModule: async () => {} }
      async resume() {}
      async close() {}
      createMediaStreamSource() {
        return { connect() {} }
      }
      createGain() {
        const node = { gain: { value: 1 }, connect() {}, disconnect() {} }
        ;(w.voiceGains as unknown[]).push(node)
        return node
      }
      createBuffer(_channels: number, length: number, rate: number) {
        return { duration: length / rate, getChannelData: () => new Float32Array(length) }
      }
      createBufferSource() {
        return {
          buffer: null,
          playbackRate: { value: 1 },
          onended: null as (() => void) | null,
          connect() {},
          disconnect() {},
          start(time: number) {
            ;(w.voiceStarts as number[]).push(time)
            ;(w.voiceRates as number[]).push(this.playbackRate.value)
          },
          stop() {},
        }
      }
    }
    w.AudioContext = Audio
    w.AudioWorkletNode = class {
      port = { onmessage: null }
      constructor() {
        w.voiceCapture = this.port
      }
      connect() {}
      disconnect() {}
    }
  })
  await page.route(/.*@google_genai.*\.js.*/, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
    export const Modality={AUDIO:'AUDIO'};
    export class GoogleGenAI {constructor(){this.live={connect:async options=>{
      window.voiceConnections??=[];
      const instance={options,inputs:[],closed:false,close(){this.closed=true},sendRealtimeInput(input){this.inputs.push(input);if(input.audioStreamEnd)queueMicrotask(()=>options.callbacks.onmessage({serverContent:{inputTranscription:{text:'',finished:true}}}))},sendClientContent(input){this.inputs.push(input)}};
      window.voiceConnections.push(instance);
      ${earlyClose ? 'options.callbacks.onclose({code:1006});' : ''}
      return instance;
    }}}}
  `,
    }),
  )
}

export async function voiceEvent(page: Page, serverContent: unknown) {
  await page.evaluate((content) => {
    const w = window as unknown as {
      voiceConnections: { options: { callbacks: { onmessage: (event: unknown) => void } } }[]
    }
    w.voiceConnections.at(-1)!.options.callbacks.onmessage({ serverContent: content })
  }, serverContent)
}

export async function voiceSamples(page: Page, level: number, frames: number) {
  await page.evaluate(
    ({ level, frames }) => {
      const { voiceCapture } = window as unknown as {
        voiceCapture: { onmessage: (event: { data: Float32Array }) => void }
      }
      const data = new Float32Array(128).fill(level)
      for (let i = 0; i < frames; i++) voiceCapture.onmessage({ data })
    },
    { level, frames },
  )
}
