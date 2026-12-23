import { claimPlayback, releasePlayback } from './playback'

// Tarayicinin yerlesik TTS'i (Web Speech API) ile kelime seslendirme.
// Kelimenin sozlukte olmasi gerekmez: utterance.lang hangi dilin fonetik
// motorunun kullanilacagini belirler, kullanicinin girdigi HER metin o dilin
// okuma kurallarina gore seslendirilir. Ucretsiz, dis servis yok, offline calisir.

const BCP47: Record<string, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  it: 'it-IT',
  es: 'es-ES',
  de: 'de-DE',
  fr: 'fr-FR',
}

function bcp47(code: string): string {
  return BCP47[code.toLowerCase()] ?? code
}

function normalizeTag(lang: string): string {
  return lang.toLowerCase().replace('_', '-')
}

let cachedVoices: SpeechSynthesisVoice[] = []

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return []
  const v = speechSynthesis.getVoices()
  if (v.length > 0) cachedVoices = v
  return cachedVoices
}

// Chrome seslerini async yukler; listeyi bastan isit ve degisince tazele.
if (typeof speechSynthesis !== 'undefined') {
  loadVoices()
  speechSynthesis.addEventListener?.('voiceschanged', () => loadVoices())
}

export function pickVoice(code: string): SpeechSynthesisVoice | null {
  const target = normalizeTag(bcp47(code))
  const prefix = target.split('-')[0]
  const candidates = loadVoices().filter((v) => normalizeTag(v.lang).startsWith(prefix))
  if (candidates.length === 0) return null
  const exact = candidates.filter((v) => normalizeTag(v.lang) === target)
  const pool = exact.length > 0 ? exact : candidates
  // Edge'in "Natural" sesleri belirgin sekilde daha iyi; yoksa varsayilan ses.
  return pool.find((v) => /natural/i.test(v.name)) ?? pool.find((v) => v.default) ?? pool[0]
}

// Ad-hoc/uydurma dillerde (orn. katalog disi 'ielts') ses bulunmaz; buton gizlenir.
export function canSpeak(code: string): boolean {
  return pickVoice(code) !== null
}

// Hizlar kullanici geri bildirimiyle ayarlandi: TTS'in "1.0"i dogal konusmadan
// hizli algilaniyor; 0.55 taban hizdir. UI carpanlari bu tabana uygulanir.
export const NORMAL_RATE = 0.55
// Direct word/sentence buttons: normal playback and half of that same baseline.
export const SPEECH_BUTTON_RATES = [1, 0.5] as const
export type SpeechPhase = 'idle' | 'speaking' | 'paused' | 'error'
export class DeviceSpeech {
  private utterance: SpeechSynthesisUtterance | null = null
  private offset = 0
  private word = 0
  private rate = 1
  private phase: SpeechPhase = 'idle'
  private text: string
  private code: string
  private onState: (phase: SpeechPhase) => void
  constructor(text: string, code: string, onState: (phase: SpeechPhase) => void) {
    this.text = text
    this.code = code
    this.onState = onState
  }
  private state(phase: SpeechPhase) {
    this.phase = phase
    this.onState(phase)
  }
  private clear() {
    const current = this.utterance
    this.utterance = null
    if (current) {
      current.onend = null
      current.onerror = null
      current.onstart = null
      current.onboundary = null
      current.onpause = null
      current.onresume = null
      speechSynthesis.cancel()
    }
  }
  stop() {
    this.clear()
    this.offset = 0
    this.word = 0
    releasePlayback(this)
    this.state('idle')
  }
  dispose() {
    this.stop()
  }
  play() {
    if (typeof speechSynthesis === 'undefined') return
    if (this.phase === 'paused' && this.utterance) {
      claimPlayback(this, () => this.stop())
      speechSynthesis.resume()
      this.state('speaking')
      return
    }
    this.clear()
    claimPlayback(this, () => this.stop())
    const u = new SpeechSynthesisUtterance(this.text.slice(this.offset)),
      voice = pickVoice(this.code)
    if (voice) u.voice = voice
    u.lang = bcp47(this.code)
    u.rate = NORMAL_RATE * this.rate
    this.utterance = u
    u.onstart = () => {
      if (this.utterance === u) this.state('speaking')
    }
    u.onboundary = (event) => {
      if (this.utterance === u) this.word = this.offset + event.charIndex
    }
    u.onpause = () => {
      if (this.utterance === u) this.state('paused')
    }
    u.onresume = () => {
      if (this.utterance === u) this.state('speaking')
    }
    u.onend = () => {
      if (this.utterance === u) {
        this.utterance = null
        this.offset = 0
        this.word = 0
        releasePlayback(this)
        this.state('idle')
      }
    }
    u.onerror = () => {
      if (this.utterance === u) {
        this.utterance = null
        releasePlayback(this)
        this.state('error')
      }
    }
    speechSynthesis.resume()
    this.state('speaking')
    speechSynthesis.speak(u)
  }
  pause() {
    if (this.utterance && this.phase === 'speaking') {
      speechSynthesis.pause()
      this.state('paused')
    }
  }
  setRate(rate: number) {
    this.rate = rate
    if (this.utterance) {
      const paused = this.phase === 'paused'
      this.offset = this.word
      this.clear()
      if (!paused) this.play()
      else this.state('paused')
    }
  }
}
