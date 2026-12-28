import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { canSpeak, DeviceSpeech, SPEECH_BUTTON_RATES, type SpeechPhase } from '../lib/speech'
import { PlayerIcon } from './PlaybackControls'

// Chrome loads its voices late; the button appears once they are there.
function useCanSpeak(code: string): boolean {
  const [, force] = useState(0)
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const handler = () => force((n) => n + 1)
    speechSynthesis.addEventListener('voiceschanged', handler)
    return () => speechSynthesis.removeEventListener('voiceschanged', handler)
  }, [])
  return canSpeak(code)
}

// All word/sentence surfaces share direct normal/half-speed playback.
// Without a voice for the language it is not shown at all.
export function SpeakButton({
  text,
  langCode,
  className = '',
  variant = 'compact',
  slow = true,
}: {
  text: string
  langCode: string
  className?: string
  variant?: 'lesson' | 'compact'
  /** Also offer half speed. */
  slow?: boolean
}) {
  const { t } = useTranslation()
  const available = useCanSpeak(langCode)
  const [phase, setPhase] = useState<SpeechPhase>('idle'),
    [speed, setSpeed] = useState(1)
  const controller = useRef<DeviceSpeech | null>(null),
    alive = useRef(true)
  useEffect(() => {
    alive.current = true
    const voice = new DeviceSpeech(text, langCode, (next) => {
      if (alive.current) setPhase(next)
    })
    controller.current = voice
    const stop = () => voice.stop()
    window.addEventListener('pagehide', stop)
    return () => {
      alive.current = false
      window.removeEventListener('pagehide', stop)
      voice.dispose()
      controller.current = null
    }
  }, [text, langCode])
  if (!available || !text.trim()) return null
  function playAt(rate: number) {
    setSpeed(rate)
    controller.current?.stop()
    controller.current?.setRate(rate)
    controller.current?.play()
  }
  function toggle(rate: number) {
    if (phase === 'speaking' && speed === rate) controller.current?.stop()
    else playAt(rate)
  }
  const compact = variant === 'compact'
  return (
    <span
      className={`${compact ? 'entry-speech-controls' : 'lesson-audio'} ${className}`}
      onClick={(event) => event.stopPropagation()}
    >
      {SPEECH_BUTTON_RATES.filter((rate) => slow || rate === 1).map((rate) => (
        <button
          type="button"
          key={rate}
          className={`speech-control ${compact ? 'btn-icon entry-speak-icon' : ''}`}
          data-tooltip={t(rate === 1 ? 'words.speak' : 'words.speakSlow')}
          aria-pressed={phase === 'speaking' && speed === rate}
          aria-label={`${t(rate === 1 ? 'words.speak' : 'words.speakSlow')}: ${text}`}
          onClick={() => toggle(rate)}
        >
          <PlayerIcon
            name={phase === 'speaking' && speed === rate ? 'stop' : rate === 1 ? 'volume' : 'slow'}
          />
        </button>
      ))}
      {phase === 'error' && <span role="status">{t('audioPlayer.error')}</span>}
    </span>
  )
}
