import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import '../listening-player.css'
import { PlaybackRates, PlayerIcon } from './PlaybackControls'
import { claimPlayback, formatPlaybackTime as clock, releasePlayback } from '../lib/playback'
export function AudioPlayer({
  src,
  title,
  audioRef,
  speed,
  position = 0,
  knownDuration,
  onProgress,
  onSpeed,
  onReload,
  loading = false,
  disabled = false,
  onEnded,
  onPause,
  onError,
  onYield,
}: {
  src: string
  title: string
  audioRef: RefObject<HTMLAudioElement | null>
  speed: number
  position?: number
  /** In seconds. The sound itself is then only loaded when it is played. */
  knownDuration?: number
  loading?: boolean
  disabled?: boolean
  onProgress?: (force?: boolean) => void
  onSpeed: (speed: number) => void
  onReload?: () => void
  onEnded?: () => void
  onPause?: () => void
  onError?: () => void
  onYield?: () => void
}) {
  const { t } = useTranslation()
  const [time, setTime] = useState(0),
    [duration, setDuration] = useState(knownDuration ?? 0),
    [playing, setPlaying] = useState(false)
  const [pending, setPending] = useState(false),
    [waiting, setWaiting] = useState(knownDuration === undefined),
    [failed, setFailed] = useState(false),
    [muted, setMuted] = useState(false)
  const mounted = useRef(true),
    dragging = useRef(false),
    lastCommit = useRef<number | null>(null)
  useEffect(() => {
    mounted.current = true
    const element = audioRef.current,
      stop = () => element?.pause()
    window.addEventListener('pagehide', stop)
    return () => {
      mounted.current = false
      window.removeEventListener('pagehide', stop)
      stop()
      if (element) releasePlayback(element)
    }
  }, [audioRef])
  useEffect(() => {
    if (disabled) audioRef.current?.pause()
  }, [disabled, audioRef])
  function readTime() {
    const element = audioRef.current
    if (!element) return
    if (!dragging.current) setTime(element.currentTime)
    setDuration(Number.isFinite(element.duration) ? element.duration : (knownDuration ?? 0))
  }
  async function toggle() {
    const element = audioRef.current
    if (!element || pending || disabled) return
    if (!element.paused) {
      element.pause()
      return
    }
    setPending(true)
    try {
      await element.play()
    } catch {
      if (mounted.current) setFailed(true)
    } finally {
      if (mounted.current) setPending(false)
    }
  }
  function commit() {
    dragging.current = false
    const element = audioRef.current
    if (element && lastCommit.current !== element.currentTime) {
      lastCommit.current = element.currentTime
      onProgress?.(true)
    }
  }
  function seek(value: number) {
    const element = audioRef.current
    if (!element) return
    element.currentTime = Math.min(duration, Math.max(0, value))
    setTime(element.currentTime)
  }
  function skip(seconds: number) {
    seek((audioRef.current?.currentTime || 0) + seconds)
    commit()
  }
  const available = duration > 0 && !failed && !disabled
  return (
    <div className="notebook-player" role="group" aria-label={title}>
      <div className="notebook-player-controls">
        <button
          type="button"
          className="notebook-player-play"
          aria-label={t(playing ? 'audioPlayer.pause' : 'audioPlayer.play')}
          disabled={pending || failed || disabled}
          onClick={() => void toggle()}
        >
          <PlayerIcon name={playing ? 'pause' : 'play'} />
        </button>
        <div className="notebook-player-timeline">
          <div className="notebook-player-time" aria-hidden="true">
            <span>{clock(time)}</span>
            <span>{clock(duration)}</span>
          </div>
          <input
            type="range"
            min="0"
            max={duration || 1}
            step="0.1"
            value={Math.min(time, duration || 0)}
            disabled={!available}
            aria-label={t('audioPlayer.seek')}
            aria-valuetext={t('audioPlayer.position', {
              current: clock(time),
              total: clock(duration),
            })}
            style={
              {
                '--played': `${duration ? Math.min(100, (time / duration) * 100) : 0}%`,
              } as React.CSSProperties
            }
            onPointerDown={() => {
              dragging.current = true
              lastCommit.current = null
            }}
            onChange={(event) => {
              seek(Number(event.target.value))
              if (!dragging.current) commit()
            }}
            onPointerUp={commit}
            onPointerCancel={commit}
            onBlur={() => {
              if (dragging.current) commit()
            }}
            onKeyUp={(event) => {
              if (
                [
                  'ArrowLeft',
                  'ArrowRight',
                  'ArrowUp',
                  'ArrowDown',
                  'Home',
                  'End',
                  'PageUp',
                  'PageDown',
                ].includes(event.key)
              )
                commit()
            }}
          />
        </div>
        <div className="notebook-player-tools">
          <button
            type="button"
            aria-label={t('audioPlayer.back')}
            disabled={!available}
            onClick={() => skip(-5)}
          >
            <PlayerIcon name="back" />
          </button>
          <button
            type="button"
            aria-label={t('audioPlayer.forward')}
            disabled={!available}
            onClick={() => skip(5)}
          >
            <PlayerIcon name="forward" />
          </button>
          <button
            type="button"
            aria-label={t(muted ? 'audioPlayer.unmute' : 'audioPlayer.mute')}
            aria-pressed={muted}
            disabled={disabled}
            onClick={() => {
              const element = audioRef.current
              if (element) {
                const wasMuted = element.muted || element.volume === 0
                element.muted = !wasMuted
                if (wasMuted && element.volume === 0) element.volume = 1
              }
            }}
          >
            <PlayerIcon name={muted ? 'muted' : 'volume'} />
          </button>
          <PlaybackRates
            speed={speed}
            disabled={failed || disabled}
            onChange={(rate) => {
              onSpeed(rate)
              const element = audioRef.current
              if (element) {
                element.playbackRate = rate
                onProgress?.(true)
              }
            }}
          />
        </div>
      </div>
      <div className="notebook-player-message" role="status" aria-live="polite">
        {failed ? (
          <>
            <span>{t('audioPlayer.error')}</span>
            {onReload && (
              <button
                type="button"
                className="btn-ghost"
                disabled={loading || disabled}
                onClick={onReload}
              >
                {t('studio.reloadAudio')}
              </button>
            )}
          </>
        ) : waiting ? (
          t('common.loading')
        ) : null}
      </div>
      <audio
        hidden
        aria-hidden="true"
        ref={audioRef}
        src={src}
        aria-label={title}
        preload={knownDuration === undefined ? 'metadata' : 'none'}
        onPlay={(event) => {
          if (disabled) {
            event.currentTarget.pause()
            return
          }
          const element = event.currentTarget
          claimPlayback(element, () => {
            element.pause()
            onYield?.()
          })
          setPlaying(true)
          lastCommit.current = null
        }}
        onPlaying={() => setWaiting(false)}
        onWaiting={(event) => {
          if (!event.currentTarget.paused) setWaiting(true)
        }}
        onCanPlay={() => setWaiting(false)}
        onPause={() => {
          setPlaying(false)
          setWaiting(false)
          if (mounted.current) {
            onProgress?.(true)
            onPause?.()
          }
        }}
        onEnded={() => {
          setPlaying(false)
          setWaiting(false)
          readTime()
          onProgress?.(true)
          onEnded?.()
        }}
        onTimeUpdate={() => {
          readTime()
          if (!dragging.current) onProgress?.()
        }}
        onSeeked={readTime}
        onVolumeChange={(event) =>
          setMuted(event.currentTarget.muted || event.currentTarget.volume === 0)
        }
        onRateChange={(event) => {
          if (event.currentTarget.playbackRate !== speed) {
            onSpeed(event.currentTarget.playbackRate)
            onProgress?.(true)
          }
        }}
        onDurationChange={readTime}
        onError={() => {
          setFailed(true)
          setPlaying(false)
          setWaiting(false)
          onError?.()
        }}
        onLoadedMetadata={() => {
          const element = audioRef.current
          if (element) {
            if (element.playbackRate !== speed) element.playbackRate = speed
            element.currentTime = Math.min(
              position,
              Number.isFinite(element.duration) ? element.duration : 0,
            )
            readTime()
          }
        }}
      />
    </div>
  )
}
