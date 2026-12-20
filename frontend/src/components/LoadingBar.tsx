import { useEffect, useState } from 'react'


function useDelayedVisibility(active: boolean, delay: number) {
  const [visible, setVisible] = useState(false)

  const [previous, setPrevious] = useState(active)
  if (previous !== active) {setPrevious(active); setVisible(false)}
  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => setVisible(true), delay)
    return () => window.clearTimeout(timer)
  }, [active, delay])

  return visible
}

export function LoadingBar({ active, label, delay = 150 }: { active: boolean; label: string; delay?: number }) {
  const visible = useDelayedVisibility(active, delay)

  return (
    <div className="relative h-0" aria-live="polite">
      {active && <span className="sr-only">{label}</span>}
      {visible && (
        <div className="loading-bar-track absolute inset-x-0 top-0 z-10" role="progressbar" aria-label={label}>
          <span className="loading-bar-line" />
        </div>
      )}
    </div>
  )
}

export function LoadingState({ label, delay = 150 }: { label: string; delay?: number }) {
  return (
    <div className="relative min-h-16" aria-busy="true">
      <LoadingBar active label={label} delay={delay} />
    </div>
  )
}

export function PageSkeleton({ label, heading = false }: { label?: string; heading?: boolean }) {
  return (
    <div className="page-skeleton" aria-busy={label ? true : undefined} aria-hidden={label ? undefined : true}>
      {label && <span className="sr-only" role="status">{label}</span>}
      {heading && <div className="page-skeleton-heading" aria-hidden="true"/>}
      <div className="page-skeleton-sheet" aria-hidden="true"><i/><i/><i/></div>
    </div>
  )
}

export function ButtonProgress({ active, label, delay = 150 }: { active: boolean; label: string; delay?: number }) {
  const visible = useDelayedVisibility(active, delay)
  return (
    <>
      {active && <span className="sr-only">{label}</span>}
      {visible && (
        <span className="button-loading-track" role="progressbar" aria-label={label}>
          <span className="button-loading-line" />
        </span>
      )}
    </>
  )
}
