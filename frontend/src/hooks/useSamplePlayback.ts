import { useEffect, useRef, useState, type RefObject, type SyntheticEvent } from 'react'
import { useStableCallback } from './useStableCallback'

/**
 * Plays the sample of a sound practice: once, again and again with a pause, or followed by the
 * learner's own recording. Only one sound on the page plays at a time.
 */
export function useSamplePlayback(
  page: RefObject<HTMLElement | null>,
  { locked, capturing, onError }: { locked: boolean; capturing: boolean; onError: () => void },
) {
  const sample = useRef<HTMLAudioElement>(null)
  const [repeat, setRepeat] = useState(false)
  const [gap, setGap] = useState(2)
  const [cycles, setCycles] = useState(0)
  const nextRound = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** The sample is playing first; the learner's own recording follows. */
  const comparing = useRef(false)

  function play(audio: HTMLAudioElement) {
    audio.currentTime = 0
    void audio.play().catch(onError)
  }
  function stopRepeating() {
    if (nextRound.current) clearTimeout(nextRound.current)
    nextRound.current = null
  }
  const stop = useStableCallback(() => {
    stopRepeating()
    comparing.current = false
    page.current?.querySelectorAll('audio').forEach((audio) => audio.pause())
  })
  useEffect(() => {
    const surface = page.current
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      stop()
      surface?.querySelectorAll('audio').forEach((audio) => {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      })
    }
  }, [page, stop])

  /** For every sound on the page. */
  function onPlay(event: SyntheticEvent<HTMLElement>) {
    const playing = event.target as HTMLAudioElement
    if (locked) {
      playing.pause()
      return
    }
    if (playing !== sample.current) stopRepeating()
    page.current?.querySelectorAll('audio').forEach((audio) => {
      if (audio !== playing) audio.pause()
    })
  }
  function onSamplePause() {
    if (!sample.current || sample.current.ended) return
    comparing.current = false
    stopRepeating()
  }
  function onSampleEnded() {
    if (comparing.current) {
      comparing.current = false
      const own = page.current?.querySelector<HTMLAudioElement>('.sound-own audio')
      if (own) play(own)
      return
    }
    setCycles((count) => count + 1)
    if (!repeat || capturing) return
    nextRound.current = setTimeout(() => {
      nextRound.current = null
      if (sample.current) play(sample.current)
    }, gap * 1000)
  }
  function playBoth() {
    if (!sample.current) return
    stop()
    comparing.current = true
    play(sample.current)
  }

  return {
    sample,
    repeat,
    setRepeat: (next: boolean) => {
      setRepeat(next)
      if (!next) stopRepeating()
    },
    gap,
    setGap,
    cycles,
    resetCycles: () => setCycles(0),
    stop,
    stopRepeating,
    playBoth,
    onPlay,
    onSamplePause,
    onSampleEnded,
  }
}
