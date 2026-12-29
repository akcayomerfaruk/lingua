import { useCallback, useEffect, useMemo, useState } from 'react'
import { ENTRY_SORTS, LEARNING_STATUSES, LEVELS, PARTS_OF_SPEECH } from '../lib/entryOptions'
import { LIST_PAGE_SIZES, type ListPageSize } from '../lib/pageSizes'
import { LIST_START } from '../lib/scrollHistory'
import type { EntrySort, LearningStatus, WordLevel } from '../types'
import { useLiveSearchParams } from './useLiveSearchParams'

type FilterKey = 'status' | 'level' | 'pos' | 'label'
const FILTER_KEYS: FilterKey[] = ['status', 'level', 'pos', 'label']

function chosen<T extends string>(params: URLSearchParams, key: FilterKey, allowed: readonly T[]) {
  const values = new Set(params.getAll(key))
  return allowed.filter((value) => values.has(value))
}

function positiveInt(value: string | null, fallback: number) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

/**
 * What is searched, filtered, sorted and shown in the word or topic list. All of it is in the address
 * except the page size, which is remembered on this device. Filters and sorting replace the address, so
 * Back leaves the list instead of undoing them one by one.
 */
export function useEntryListQuery(kind: 'words' | 'topics') {
  const [params, setParams] = useLiveSearchParams()
  const search = params.get('search') ?? ''
  const page = positiveInt(params.get('page'), 1)
  const sort: EntrySort = ENTRY_SORTS.find((value) => value === params.get('sort')) ?? 'created_asc'
  const filters = useMemo(() => {
    const parts = kind === 'words' ? [...new Set(params.getAll('pos').filter(Boolean))] : []
    const known = PARTS_OF_SPEECH.filter((part) => parts.includes(part))
    return {
      statuses: chosen<LearningStatus>(params, 'status', LEARNING_STATUSES),
      levels: chosen<WordLevel>(params, 'level', LEVELS),
      parts: [...known, ...parts.filter((part) => !known.includes(part as never)).sort()],
      labelIds: [
        ...new Set(
          params
            .getAll('label')
            .map(Number)
            .filter((id) => Number.isInteger(id) && id > 0),
        ),
      ].sort((a, b) => a - b),
    }
  }, [params, kind])

  // What is being typed runs ahead of the address, until that changes some other way.
  const [typed, setTyped] = useState({ search, input: search })
  if (typed.search !== search) setTyped({ search, input: search })
  const searchInput = typed.search === search ? typed.input : search
  function setSearchInput(input: string) {
    setTyped({ search, input })
  }

  const storageKey = `vocafolio.${kind}.pageSize`
  const [pageSize, setPageSize] = useState<ListPageSize>(() => {
    const stored = Number(localStorage.getItem(storageKey))
    return LIST_PAGE_SIZES.find((size) => size === stored) ?? 10
  })

  useEffect(() => {
    const value = searchInput.trim()
    if (value === search) return
    const timer = window.setTimeout(() => {
      setParams(
        (next) => {
          if (value) next.set('search', value)
          else next.delete('search')
          next.set('page', '1')
          return next
        },
        { replace: true },
      )
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, searchInput, setParams])

  function setSort(value: EntrySort) {
    setParams(
      (next) => {
        next.set('sort', value)
        next.set('page', '1')
        return next
      },
      { replace: true },
    )
  }

  function goToPage(value: number, replace = false) {
    setParams(
      (next) => {
        next.set('page', String(value))
        return next
      },
      { replace, state: LIST_START },
    )
  }

  /** Fewer entries than before can leave the address on a page that is gone. */
  const stayWithin = useCallback(
    (totalPages: number) => {
      const last = Math.max(1, totalPages)
      if (page <= last) return
      setParams(
        (next) => {
          next.set('page', String(last))
          return next
        },
        { replace: true },
      )
    },
    [page, setParams],
  )

  /** Keeps the first entry on screen in view. */
  function changePageSize(size: ListPageSize) {
    setPageSize(size)
    localStorage.setItem(storageKey, String(size))
    goToPage(Math.floor(((page - 1) * pageSize) / size) + 1, true)
  }

  /** Adds or removes one value of a filter; `null` removes them all. */
  function toggle(key: FilterKey, value: string | number | null) {
    setParams(
      (next) => {
        const values = new Set(next.getAll(key))
        next.delete(key)
        if (value !== null) {
          if (!values.delete(String(value))) values.add(String(value))
          values.forEach((item) => next.append(key, item))
        }
        next.set('page', '1')
        return next
      },
      { replace: true },
    )
  }

  function clear() {
    setSearchInput('')
    setParams(
      (next) => {
        for (const key of ['search', 'page', ...FILTER_KEYS]) next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  return {
    ...filters,
    search,
    searchInput,
    setSearchInput,
    sort,
    setSort,
    page,
    goToPage,
    stayWithin,
    pageSize,
    changePageSize,
    toggle,
    clear,
  }
}

export type EntryListQuery = ReturnType<typeof useEntryListQuery>
