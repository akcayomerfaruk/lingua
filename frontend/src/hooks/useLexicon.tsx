import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReadingCandidate, ReadingSelection } from '../api/reading'
import { ApiError } from '../api/client'
import { ExplanationDialog } from '../components/ExplanationDialog'
import type { Collection } from './useCollection'
import '../reading.css'

/** What a selected text belongs to: its identity for the cache, and how the server explains it. */
export interface LexiconSource {
  key: string
  explain: (selection: ReadingSelection) => Promise<ReadingCandidate>
}
export type Lookup = ReadingSelection & { source: LexiconSource }

/** Explains an expression in its sentence and collects it; `dialogs` must be rendered. */
export function useLexicon(
  collection: Collection,
  target?: string,
  {
    collectLabel,
    onCollected,
  }: { collectLabel?: string; onCollected?: (lookup: Lookup) => void } = {},
) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<Lookup | null>(null)
  const [candidate, setCandidate] = useState<ReadingCandidate | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(0)
  const cache = useRef(new Map<string, ReadingCandidate>())
  useEffect(() => {
    const pending = request
    return () => {
      pending.current++
    }
  }, [])
  async function explain(value: Lookup) {
    const id = ++request.current
    setSelected(value)
    setError('')
    setCandidate(null)
    const key = JSON.stringify([value.source.key, value.start, value.end])
    const existing = cache.current.get(key)
    if (existing) {
      setCandidate(existing)
      setBusy(false)
      return
    }
    setBusy(true)
    try {
      const next = await value.source.explain({
        selection: value.selection,
        start: value.start,
        end: value.end,
      })
      if (id !== request.current) return
      setCandidate(next)
      if (next.reliable) {
        if (cache.current.size >= 100) cache.current.delete(cache.current.keys().next().value!)
        cache.current.set(key, next)
      }
    } catch (cause) {
      if (id === request.current)
        setError(
          t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {
            defaultValue: t('studio.error'),
          }),
        )
    } finally {
      if (id === request.current) setBusy(false)
    }
  }
  function close() {
    request.current++
    setSelected(null)
    setCandidate(null)
    setBusy(false)
    setError('')
    window.getSelection()?.removeAllRanges()
  }
  const collected = !!candidate && collection.has(candidate)
  const dialogs = selected && (
    <ExplanationDialog
      selection={selected.selection}
      candidate={candidate}
      targetCode={target}
      analyzing={busy}
      error={error}
      collect={
        candidate?.reliable && !candidate.existing_id && candidate.token
          ? {
              label: collected
                ? t('reading.collected')
                : (collectLabel ?? t('reading.collectForReading')),
              disabled: collected || collection.full,
              onClick: () => {
                collection.add(candidate)
                onCollected?.(selected)
                close()
              },
            }
          : undefined
      }
      onRetry={() => void explain(selected)}
      onClose={close}
    />
  )
  return { explain, dialogs, open: !!selected }
}
