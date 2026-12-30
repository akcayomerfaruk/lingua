import { useSyncExternalStore } from 'react'

/** From here on the number of calls left for today is shown. */
export const FEW_CALLS = 20

let left: number | undefined
const listeners = new Set<() => void>()

export function setCallsLeft(value: number) {
  if (value === left) return
  left = value
  listeners.forEach((listener) => listener())
}

/** The server adds the header to every answer that took a call. */
export function readCallsLeft(headers: Headers) {
  const value = headers.get('X-AI-Calls-Left')
  if (value !== null) setCallsLeft(Number(value))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useCallsLeft = () => useSyncExternalStore(subscribe, () => left)
