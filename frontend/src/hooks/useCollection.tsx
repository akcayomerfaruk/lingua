import { useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { readingApi, type ReadingCandidate, type ReadingRevision } from '../api/reading'
import { ApiError } from '../api/client'
import { CollectionDialog } from '../components/CollectionDialog'
import { NavigationIcon } from '../components/NavigationIcon'
import { useNotebookSaveNotification } from './useNotebookSaveNotification'
import { useOperationNotification } from './useOperationNotification'

const LIMIT = 50
/** The AI prepares this many entries at a time. */
const WORKERS = 3
/** After these errors the next entry would fail too. */
const STOPPING = [
  'daily_ai_limit',
  'quota_exceeded',
  'provider_rate_limited',
  'missing_key',
  'authentication_failed',
]

export interface CollectedEntry {
  id: number
  entry: ReadingCandidate
  chosen: boolean
  state: 'waiting' | 'saving' | 'saved' | 'failed'
  /** Kept when only saving failed, so that nothing is prepared twice. */
  prepared?: ReadingCandidate
}

const keyOf = (c: ReadingCandidate) =>
  `${c.kind}|${c.term.trim().toLocaleLowerCase()}|${c.meaning.trim().toLocaleLowerCase()}|${c.kind === 'topic' ? c.description : ''}`

/**
 * Words and topics picked up while studying. Collecting is instant; the details of an entry are
 * prepared only when it is chosen for the notebook. `dialog` must be rendered.
 */
export function useCollection(
  courseId: number,
  targetCode?: string,
  /** The dialog is the only way to the entries, so closing it drops what was not added. */
  { dropOnClose = false }: { dropOnClose?: boolean } = {},
) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const notify = useOperationNotification()
  const notifySaved = useNotebookSaveNotification()
  const [items, setItems] = useState<CollectedEntry[]>([])
  const [shown, setShown] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const lastId = useRef(0)
  const waiting = items.filter((item) => item.state !== 'saved')
  const chosen = waiting.filter((item) => item.chosen)

  const errorText = (cause: unknown) =>
    t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {
      defaultValue: t('studio.error'),
    })
  function change(id: number, changes: Partial<CollectedEntry>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)))
  }

  function add(entry: ReadingCandidate) {
    const id = ++lastId.current
    setItems((current) => [
      ...current.filter((item) => item.state !== 'saved'),
      { id, entry, chosen: true, state: 'waiting' },
    ])
    // Where the list opens at once, it shows the entry itself.
    if (!dropOnClose) notify(t('reading.collectedMark'))
  }

  async function revise(id: number, changes: ReadingRevision) {
    const { token } = items.find((item) => item.id === id)!.entry
    try {
      change(id, {
        entry: await readingApi.revise(courseId, token!, changes),
        prepared: undefined,
        state: 'waiting',
      })
    } catch (cause) {
      throw new Error(errorText(cause), { cause })
    }
  }

  /** Adds the chosen entries, each on its own, so one failure does not hold up the others. */
  async function save() {
    if (saving || !chosen.length) return
    setSaving(true)
    setError('')
    const queue = [...chosen]
    const added = { words: 0, topics: 0 }
    let saved = 0
    let failure: unknown
    async function work() {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const { id, entry } = item
        change(id, { state: 'saving' })
        try {
          const prepared = item.prepared ?? (await readingApi.prepare(courseId, entry.token!))
          change(id, { prepared })
          const result = await readingApi.save(courseId, [prepared.token!])
          added.words += result.added?.words ?? 0
          added.topics += result.added?.topics ?? 0
          saved++
          change(id, { state: 'saved' })
        } catch (cause) {
          failure = cause
          if (cause instanceof ApiError && STOPPING.includes(cause.code ?? '')) queue.length = 0
          change(id, { state: 'failed' })
        }
      }
    }
    await Promise.all(Array.from({ length: WORKERS }, work))
    if (saved) {
      notifySaved(added)
      void qc.invalidateQueries({ queryKey: ['languages'] })
      void qc.invalidateQueries({ queryKey: ['learning-path', courseId, 'picker'] })
    }
    setSaving(false)
    if (failure) {
      setError(errorText(failure))
      // Its window may have been closed meanwhile.
      setShown(true)
      return
    }
    setItems((current) => current.filter((item) => item.state !== 'saved'))
    setShown(false)
  }

  function close() {
    setShown(false)
    if (!saving) setError('')
    if (dropOnClose && !saving) setItems([])
  }

  /** @param leaving set while the page is about to be left: what happens then */
  function dialog(leaving?: { stay: () => void; leave: () => void }): ReactNode {
    if (!shown && !leaving) return null
    return (
      <CollectionDialog
        items={items}
        saving={saving}
        error={error}
        targetCode={targetCode}
        dropOnClose={dropOnClose}
        onChoose={(id, value) => change(id, { chosen: value })}
        onRevise={revise}
        onAdd={() => void save()}
        onClose={() => {
          leaving?.stay()
          close()
        }}
        onLeave={leaving?.leave}
      />
    )
  }

  return {
    /** Everything not in the notebook yet. */
    count: waiting.length,
    /** Leaving the page would lose what was chosen. */
    unsaved: chosen.length > 0,
    full: waiting.length >= LIMIT,
    shown,
    has: (candidate: ReadingCandidate) =>
      waiting.some((item) => keyOf(item.entry) === keyOf(candidate)),
    add,
    show: () => setShown(true),
    dialog,
    button: (
      <button
        type="button"
        className="btn-secondary reading-collection-trigger"
        onClick={() => setShown(true)}
      >
        <NavigationIcon name="notebooks" />
        {t('reading.collectedTitle')}
        <span className={waiting.length ? 'has-items' : ''}>{waiting.length}</span>
      </button>
    ),
  }
}
export type Collection = ReturnType<typeof useCollection>
