import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  LiveConversation,
  type LiveToken,
  type SpeechSegment,
  type VoiceState,
} from '../lib/liveConversation'
import { PlaybackRates, PlayerIcon } from './PlaybackControls'
import { NavigationIcon } from './NavigationIcon'

export function LivePractice({
  nextSequence,
  token,
  onSegment,
  onPartial,
  onState,
  controllerRef,
  disabled = false,
}: {
  nextSequence: number
  token: () => Promise<LiveToken>
  onSegment: (segment: SpeechSegment) => void
  onPartial: (segments: SpeechSegment[]) => void
  onState: (state: VoiceState) => void
  controllerRef: { current: LiveConversation | null }
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [view, setView] = useState<VoiceState>({ phase: 'idle', muted: false, level: 0, model: '' })
  const [speed, setSpeed] = useState(1),
    [outputMuted, setOutputMuted] = useState(false)
  const playback = useRef({ speed: 1, outputMuted: false })
  const callbacks = useRef({ token, onSegment, onPartial, onState })
  useEffect(() => {
    callbacks.current = { token, onSegment, onPartial, onState }
  }, [token, onSegment, onPartial, onState])
  useEffect(() => {
    const voice = new LiveConversation({
      nextSequence,
      token: () => callbacks.current.token(),
      onSegment: (s) => callbacks.current.onSegment(s),
      onPartial: (s) => callbacks.current.onPartial(s),
      onState: (s) => {
        setView(s)
        callbacks.current.onState(s)
      },
    })
    voice.setPlaybackRate(playback.current.speed)
    voice.muteOutput(playback.current.outputMuted)
    controllerRef.current = voice
    const expired = () => voice.dispose()
    window.addEventListener('lingua:practice-expired', expired)
    return () => {
      window.removeEventListener('lingua:practice-expired', expired)
      voice.dispose()
      controllerRef.current = null
    }
  }, [controllerRef, nextSequence])
  const stopped = view.phase === 'idle' || view.phase === 'error'
  const connecting = ['connecting', 'reconnecting', 'stopping'].includes(view.phase)
  return (
    <div className="voice-controls">
      <div className="voice-session-actions">
        <div className="voice-status" role="status">
          <span
            className={`voice-indicator phase-${view.phase}`}
            aria-hidden="true"
            style={{ transform: `scale(${1 + view.level * 0.4})` }}
          />
          {t(`speaking.phases.${view.phase}`)}
        </div>
        <div className="voice-buttons">
          {stopped ? (
            <button
              className="btn-primary spread-action"
              disabled={disabled}
              onClick={() => void controllerRef.current?.start()}
            >
              <NavigationIcon name="microphone" />
              {t(view.phase === 'error' ? 'insights.retry' : 'speaking.start')}
            </button>
          ) : (
            <>
              <button
                className="btn-secondary spread-action"
                disabled={connecting}
                aria-pressed={view.muted}
                onClick={() =>
                  view.muted ? controllerRef.current?.resume() : controllerRef.current?.pause()
                }
              >
                {t(view.muted ? 'speaking.unmute' : 'speaking.mute')}
              </button>
              <button
                className="btn-secondary spread-action"
                disabled={connecting || view.phase !== 'speaking'}
                onClick={() => controllerRef.current?.interrupt()}
              >
                {t('speaking.interrupt')}
              </button>
              <button
                className="btn-ghost spread-action"
                disabled={view.phase === 'stopping'}
                onClick={() => void controllerRef.current?.stop()}
              >
                {t('speaking.pauseCall')}
              </button>
            </>
          )}
        </div>
      </div>
      <div
        className="voice-output-player notebook-player"
        role="group"
        aria-label={t('audioPlayer.liveOutput')}
      >
        <PlaybackRates
          speed={speed}
          disabled={disabled || connecting}
          onChange={(rate) => {
            setSpeed(rate)
            playback.current.speed = rate
            controllerRef.current?.setPlaybackRate(rate)
          }}
        />
        <div className="voice-output-footer">
          <p className="sound-help">{t('audioPlayer.liveHint')}</p>
          <div className="notebook-player-tools">
            <button
              type="button"
              aria-label={t(outputMuted ? 'audioPlayer.unmute' : 'audioPlayer.mute')}
              aria-pressed={outputMuted}
              onClick={() => {
                const muted = !outputMuted
                setOutputMuted(muted)
                playback.current.outputMuted = muted
                controllerRef.current?.muteOutput(muted)
              }}
            >
              <PlayerIcon name={outputMuted ? 'muted' : 'volume'} />
            </button>
          </div>
        </div>
      </div>
      {view.error && (
        <p role="alert" className="reading-error">
          {t(`speaking.errors.${view.error}`, {
            defaultValue: t(`studio.errors.${view.error}`, { defaultValue: t('studio.liveError') }),
          })}{' '}
          <Link to="/settings">{t('studio.settings')}</Link>
        </p>
      )}
    </div>
  )
}
