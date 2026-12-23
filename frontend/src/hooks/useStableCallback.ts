import { useCallback, useLayoutEffect, useRef } from 'react'

/** Keeps one identity while always running the latest version, so memoized rows are not redrawn. */
export function useStableCallback<Args extends unknown[]>(callback: (...args: Args) => void) {
  const latest = useRef(callback)
  useLayoutEffect(() => {
    latest.current = callback
  })
  return useCallback((...args: Args) => latest.current(...args), [])
}
