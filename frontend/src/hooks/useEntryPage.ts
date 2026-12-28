import { useCallback, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ENTRY_START } from '../lib/scrollHistory'
import { useLiveSearchParams } from './useLiveSearchParams'
import { useWideScreen } from './useWideScreen'

/**
 * Where only one page of the notebook fits, a chosen entry takes the place of the list. The address
 * names it, so the browser's Back leads to the list as it was left.
 */
export function useEntryPage() {
  const wide = useWideScreen()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [params, setParams] = useLiveSearchParams()
  const id = Number(params.get('entry'))
  const entryId = !wide && Number.isInteger(id) && id > 0 ? id : null
  const fromList = !!(state as { entryStart?: boolean } | null)?.entryStart

  const show = useCallback(
    (next: number, page?: number) =>
      setParams(
        (current) => {
          const target = new URLSearchParams(current)
          target.set('entry', String(next))
          if (page) target.set('page', String(page))
          return target
        },
        // Turning from one entry to the next stays one step away from the list.
        { replace: entryId !== null, state: entryId === null || fromList ? ENTRY_START : null },
      ),
    [entryId, fromList, setParams],
  )
  const close = useCallback(() => {
    if (fromList) void navigate(-1)
    else
      setParams(
        (current) => {
          const target = new URLSearchParams(current)
          target.delete('entry')
          return target
        },
        { replace: true },
      )
  }, [fromList, navigate, setParams])

  // The focus follows: into the entry, and back to its line in the list.
  const previous = useRef(entryId)
  useEffect(() => {
    if (previous.current === entryId) return
    const opened = previous.current === null
    previous.current = entryId
    if (entryId !== null && !opened) return
    document
      .querySelector<HTMLElement>(
        opened ? '.library-book > .book-page' : '.library-book .is-selected .notebook-row-select',
      )
      ?.focus({ preventScroll: true })
  }, [entryId])

  return { entryId, show, close }
}
