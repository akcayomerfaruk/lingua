import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LIST_START } from '../lib/scrollHistory'

export const HISTORY_PAGE_SIZES = [5, 10, 25]

/**
 * Search, order and page of a history list. They live in the address; what is usual is left out of it.
 * A `fixedSize` list has neither a page size nor a status to choose, so an old address loses both.
 */
export function useHistoryParams(defaultSize: number, fixedSize = false) {
  const [address, setParams] = useSearchParams()
  const params = new URLSearchParams(address)
  if (fixedSize) for (const key of ['size', 'status']) params.delete(key)
  const search = params.get('q')?.slice(0, 100) ?? ''
  const sort: 'oldest' | 'newest' = params.get('sort') === 'oldest' ? 'oldest' : 'newest'
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  const size = Number(params.get('size'))
  const pageSize = HISTORY_PAGE_SIZES.includes(size) ? size : defaultSize
  const [debouncedSearch, setDebouncedSearch] = useState(search)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  function change(values: Record<string, string | number>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value === '' || (key === 'page' && value === 1) || (key === 'sort' && value === 'newest'))
        next.delete(key)
      else next.set(key, String(value))
    }
    const turning = Object.keys(values).join() === 'page'
    setParams(next, { replace: true, state: turning ? LIST_START : undefined })
  }

  return { params, search, debouncedSearch, sort, page, pageSize, change }
}
