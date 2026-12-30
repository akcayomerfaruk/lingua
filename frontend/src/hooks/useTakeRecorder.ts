import { useEffect, useRef, useState } from 'react'
import { SoundRecorder, type CaptureState } from '../lib/soundRecorder'
import { useStableCallback } from './useStableCallback'

/** A recording that has not been sent yet, with the text it belongs to. */
export type NewTake = {
  blob: Blob
  uid: string
  segment: string
  referenceId: string
  url: string
}

/** Records the learner for as long as the page is open. */
export function useTakeRecorder(onError: (code: string) => void) {
  const [capture, setCapture] = useState<CaptureState>({ phase: 'idle', seconds: 0 })
  const [pending, setPending] = useState<NewTake | null>(null)
  const recorder = useRef<SoundRecorder | null>(null)
  const subject = useRef({ segment: 'all', referenceId: '' })
  const fail = useStableCallback(onError)
  useEffect(() => {
    const current = new SoundRecorder({
      state: setCapture,
      error: fail,
      complete: (blob) =>
        setPending({
          blob,
          url: URL.createObjectURL(blob),
          uid: crypto.randomUUID(),
          ...subject.current,
        }),
    })
    recorder.current = current
    const cancel = () => current.cancel()
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('pagehide', cancel)
      cancel()
    }
  }, [fail])
  useEffect(() => {
    if (pending) return () => URL.revokeObjectURL(pending.url)
  }, [pending])

  return {
    capture,
    pending,
    clearPending: () => setPending(null),
    start: (segment: string, referenceId: string) => {
      subject.current = { segment, referenceId }
      void recorder.current?.start()
    },
    stop: () => recorder.current?.stop(),
    cancel: () => recorder.current?.cancel(),
  }
}
