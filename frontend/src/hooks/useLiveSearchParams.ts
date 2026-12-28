import { useCallback } from 'react'
import { useSearchParams, type NavigateOptions } from 'react-router-dom'

/**
 * The router hands a change the address of the last render, so of two changes close together the
 * second undoes the first. Here each change starts from the address as it stands.
 */
export function useLiveSearchParams() {
  const [params, setParams] = useSearchParams()
  const change = useCallback(
    (next: (current: URLSearchParams) => URLSearchParams, options?: NavigateOptions) =>
      setParams(() => next(new URLSearchParams(window.location.search)), options),
    [setParams],
  )
  return [params, change] as const
}
