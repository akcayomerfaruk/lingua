import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { readingApi, type ReadingCandidate, type ReadingSelection } from '../api/reading'
import { ApiError } from '../api/client'
import { ExplanationDialog } from '../components/ExplanationDialog'
import { ReadingCollection } from '../components/ReadingCollection'
import { useNotebookSaveNotification } from './useNotebookSaveNotification'
import '../reading.css'

/** What a selected text belongs to: its identity for the cache, and how the server explains it. */
export interface LexiconSource {
  key: string
  explain: (selection: ReadingSelection) => Promise<ReadingCandidate>
}
export type Lookup = ReadingSelection & { source: LexiconSource }

/** Explains an expression in its sentence and saves it to the notebook; `dialogs` must be rendered. */
export function useLexicon(courseId: number, target?: string, onSaved?: () => void) {
  const { t } = useTranslation()
  const notifySaved = useNotebookSaveNotification()
  const qc = useQueryClient()
  const [selected, setSelected] = useState<Lookup | null>(null)
  const [candidate, setCandidate] = useState<ReadingCandidate | null>(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [items, setItems] = useState<ReadingCandidate[]>([])
  const request = useRef(0)
  const cache = useRef(new Map<string, ReadingCandidate>())
  useEffect(() => {
    const pending = request
    return () => {
      pending.current++
    }
  }, [])
  const errorText = (cause: unknown) =>
    t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {
      defaultValue: t('studio.error'),
    })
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
      if (id === request.current) setError(errorText(cause))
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
  async function collect() {
    if (!candidate?.token || saving) return
    const id = ++request.current
    setSaving(true)
    setError('')
    try {
      const next = await readingApi.prepare(courseId, candidate.token)
      if (id !== request.current) return
      close()
      setItems([next])
      setSaving(false)
    } catch (cause) {
      if (id === request.current) {
        setError(errorText(cause))
        setSaving(false)
      }
    }
  }
  async function save() {
    if (saving) return
    const id = ++request.current
    setSaving(true)
    setError('')
    try {
      const { added } = await readingApi.save(
        courseId,
        items.map((item) => item.token!),
      )
      if (id !== request.current) return
      notifySaved(added)
      onSaved?.()
      setItems([])
      cache.current.clear()
      void qc.invalidateQueries({ queryKey: ['languages'] })
      void qc.invalidateQueries({ queryKey: ['learning-path', courseId, 'picker'] })
    } catch (cause) {
      if (id === request.current) setError(errorText(cause))
    } finally {
      if (id === request.current) setSaving(false)
    }
  }
  function closeCollection() {
    setItems([])
    setError('')
  }
  const dialogs = (
    <>
      {selected && (
        <ExplanationDialog
          selection={selected.selection}
          candidate={candidate}
          targetCode={target}
          analyzing={busy}
          error={error}
          collect={
            candidate?.reliable && !candidate.existing_id && candidate.token
              ? {
                  label: t(saving ? 'reading.preparingEntry' : 'reading.collect'),
                  busy: saving,
                  onClick: () => void collect(),
                }
              : undefined
          }
          onRetry={() => void explain(selected)}
          onClose={close}
        />
      )}
      {items.length > 0 && (
        <ReadingCollection
          items={items}
          saving={saving}
          error={error}
          targetCode={target}
          onClose={closeCollection}
          onRemove={closeCollection}
          onSave={() => void save()}
          onRevise={async (index, changes) => {
            const id = request.current
            try {
              const next = await readingApi.revise(courseId, items[index].token!, changes)
              if (id === request.current) setItems([next])
            } catch (cause) {
              throw new Error(errorText(cause), { cause })
            }
          }}
        />
      )}
    </>
  )
  return { explain, dialogs, open: !!selected || items.length > 0 }
}
