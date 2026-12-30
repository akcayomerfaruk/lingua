import { useEffect, useState, type RefObject } from 'react'
import type { LessonStage } from '../api/learningPath'

// Reading progress is local to the current stage and never changes study scores.
export function useLessonReadingProgress(
  surface: RefObject<HTMLElement | null>,
  stage: LessonStage,
) {
  const [progress, setProgress] = useState({ stage, value: 0 })
  if (progress.stage !== stage) setProgress({ stage, value: 0 })
  useEffect(() => {
    const element = surface.current
    if (!element || (stage !== 'learn' && stage !== 'done')) return
    const origin = window.scrollY
    let frame = 0
    function measure() {
      frame = 0
      if (!element) return
      const distance =
        element.getBoundingClientRect().bottom + window.scrollY - window.innerHeight - origin
      const value =
        distance <= 1 ? 1 : Math.min(1, Math.max(0, (window.scrollY - origin) / distance))
      setProgress((previous) => {
        const next = previous.stage === stage ? Math.max(previous.value, value) : value
        return previous.stage === stage && previous.value === next
          ? previous
          : { stage, value: next }
      })
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(measure)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(element)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    schedule()
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.cancelAnimationFrame(frame)
    }
  }, [surface, stage])
  return progress.stage === stage ? progress.value : 0
}
