import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

/**
 * Holds back leaving the page while something on it would be lost: the browser asks when the tab
 * is closed, the page itself when a link is followed. Only one can be in use at a time.
 */
export function useLeaveBlocker(active: boolean) {
  const blocker = useBlocker(active)
  useEffect(() => {
    if (!active) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
  return blocker
}
