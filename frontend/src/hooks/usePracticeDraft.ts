import { useEffect, useRef, useState } from 'react'
import type { usePracticeSession } from './usePracticeSession'

/**
 * A text that saves itself: shortly after the typing stops, and at once when the page is left.
 * Closing the browser asks first while something is not saved yet.
 */
export function usePracticeDraft({
  current,
  act,
}: Pick<ReturnType<typeof usePracticeSession>, 'current' | 'act'>) {
  const [text, setText] = useState(current.current.state.draft)
  // Read when a save runs: the text may have changed since it was asked for.
  const latest = useRef(text)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [status, setStatus] = useState<'saved' | 'waiting' | 'failed'>('saved')

  const unsaved = () =>
    current.current.status === 'active' && latest.current !== current.current.state.draft

  async function save() {
    clearTimeout(timer.current)
    try {
      if (unsaved()) await act('draft', { text: latest.current })
      if (!unsaved()) setStatus('saved')
    } catch (cause) {
      setStatus('failed')
      throw cause
    }
  }
  /** Failures show in the status; the next change tries again. */
  function edit(value: string) {
    latest.current = value
    setText(value)
    setStatus('waiting')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void save().catch(() => {}), 900)
  }

  const leave = useRef(() => {})
  useEffect(() => {
    leave.current = () => void save().catch(() => {})
  })
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (current.current.status === 'active' && latest.current !== current.current.state.draft)
        event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      leave.current()
    }
  }, [current])

  return { text, latest, status, edit, save }
}
