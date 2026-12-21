import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { isJava } from '../api/backend'
import { backendUrl, forgetLivePractice, practicePath, sendDiscard, sendHeartbeat } from '../api/practice'

/** Releases content on exit, including tab close. Deferred cleanup tolerates StrictMode. */
export function useTransientPractice(course: number, id: number | undefined) {
  const pending = useRef<{course: number; id: number; timer: ReturnType<typeof setTimeout>} | undefined>(undefined)
  const queryClient = useQueryClient()
  useEffect(() => {
    if (pending.current?.course === course && pending.current.id === id) clearTimeout(pending.current.timer)
    if (id === undefined || id >= 0) return
    const release = () => {
      forgetLivePractice(course, id)
      void sendDiscard(course, id)
      void queryClient.cancelQueries({queryKey: ['practice', course, String(id)]})
      queryClient.removeQueries({queryKey: ['practice', course, String(id)]})
      queryClient.removeQueries({queryKey: ['recordings', course, String(id)]})
    }
    const clearCache = () => {
      void queryClient.cancelQueries({queryKey: ['practice', course, String(id)]})
      queryClient.removeQueries({queryKey: ['practice', course, String(id)]})
      queryClient.removeQueries({queryKey: ['recordings', course, String(id)]})
    }
    const pageExit = () => {
      clearCache()
      forgetLivePractice(course, id)
      // A beacon cannot carry the CSRF header the Java backend asks for.
      if (isJava) void sendDiscard(course, id)
      else navigator.sendBeacon(`${backendUrl}${practicePath(course)}/${id}/discard`)
    }
    const pageReturn = (event: PageTransitionEvent) => {if (event.persisted) window.location.reload()}
    const beat = () => {
      void sendHeartbeat(course, id).then(response => {if(response.status === 404) window.dispatchEvent(new Event('lingua:practice-expired'))}).catch(() => {})
    }
    const heartbeat = setInterval(beat, 30000)
    const visible = () => {if(document.visibilityState === 'visible') beat()}
    document.addEventListener('visibilitychange',visible)
    window.addEventListener('pagehide', pageExit)
    window.addEventListener('pageshow', pageReturn)
    return () => {
      clearInterval(heartbeat)
      document.removeEventListener('visibilitychange',visible)
      window.removeEventListener('pagehide', pageExit)
      window.removeEventListener('pageshow', pageReturn)
      pending.current = {course, id, timer: setTimeout(release, 0)}
    }
  }, [course, id, queryClient])
}
