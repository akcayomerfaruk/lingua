import { visibleTop } from '../lib/menuPlacement'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { readingApi, type ReadingCandidate, type ReadingSelection } from '../api/reading'
import { ApiError } from '../api/client'
import { Modal } from './Modal'
import { ReadingCollection } from './ReadingCollection'
import { useNotebookSaveNotification } from '../hooks/useNotebookSaveNotification'
import { NavigationIcon } from './NavigationIcon'
import '../reading.css'

/** What a selected text belongs to: its identity for the cache, and how the server explains it. */
export interface LexiconSource {
  key: string
  explain: (selection: ReadingSelection) => Promise<ReadingCandidate>
}
type Selection = ReadingSelection & { source: LexiconSource; x: number; y: number }

/**
 * Explains a selected expression and saves it to the notebook.
 * @param marker selects the texts that may be looked up; a selection never spans two of them
 * @param sourceOf the context of a marked text, or null if it cannot be looked up; must be stable
 */
export function TextLexicon({
  courseId,
  container,
  target,
  disabled = false,
  marker,
  sourceOf,
}: {
  courseId: number
  container: RefObject<HTMLElement | null>
  target?: string
  disabled?: boolean
  marker: string
  sourceOf: (element: HTMLElement) => LexiconSource | null
}) {
  const { t } = useTranslation()
  const notifySaved = useNotebookSaveNotification()
  const qc = useQueryClient()
  const [selection, setSelection] = useState<Selection | null>(null)
  const [selected, setSelected] = useState<Selection | null>(null)
  const [candidate, setCandidate] = useState<ReadingCandidate | null>(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [items, setItems] = useState<ReadingCandidate[]>([])
  const request = useRef(0)
  const cache = useRef(new Map<string, ReadingCandidate>())
  const dialogOpen = useRef(false)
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
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function capture() {
      if (dialogOpen.current || disabled) {
        setSelection(null)
        return
      }
      const selectedText = window.getSelection()
      if (!selectedText?.rangeCount || selectedText.isCollapsed) {
        setSelection(null)
        return
      }
      const range = selectedText.getRangeAt(0)
      const node =
        range.startContainer.nodeType === Node.ELEMENT_NODE
          ? (range.startContainer as Element)
          : range.startContainer.parentElement
      const sentence = node?.closest<HTMLElement>(marker)
      if (
        !sentence ||
        !container.current?.contains(sentence) ||
        !sentence.contains(range.endContainer)
      ) {
        setSelection(null)
        return
      }
      const source = sourceOf(sentence)
      if (!source) {
        setSelection(null)
        return
      }
      const passage = sentence.textContent ?? '',
        raw = range.toString(),
        text = raw.trim()
      if (!text || Array.from(text).length > 500) {
        setSelection(null)
        return
      }
      const prefix = range.cloneRange()
      prefix.selectNodeContents(sentence)
      prefix.setEnd(range.startContainer, range.startOffset)
      const start =
        Array.from(prefix.toString()).length + Array.from(raw.match(/^\s*/u)?.[0] ?? '').length
      const end = start + Array.from(text).length
      if (Array.from(passage).slice(start, end).join('') !== text) {
        setSelection(null)
        return
      }
      const rect = range.getBoundingClientRect()
      const highest = visibleTop() + 12
      setSelection({
        source,
        selection: text,
        start,
        end,
        x: Math.max(95, Math.min(window.innerWidth - 95, rect.left + rect.width / 2)),
        y: Math.max(
          highest,
          Math.min(
            window.innerHeight - 60,
            rect.top > highest + 53 ? rect.top - 50 : rect.bottom + 10,
          ),
        ),
      })
    }
    function changed() {
      clearTimeout(timer)
      timer = setTimeout(capture, 120)
    }
    changed()
    document.addEventListener('selectionchange', changed)
    window.addEventListener('scroll', changed, true)
    window.addEventListener('resize', changed)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('selectionchange', changed)
      window.removeEventListener('scroll', changed, true)
      window.removeEventListener('resize', changed)
    }
  }, [container, disabled, marker, sourceOf])
  async function explain(value: Selection) {
    const id = ++request.current
    dialogOpen.current = true
    setSelected(value)
    setSelection(null)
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
    dialogOpen.current = false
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
      dialogOpen.current = true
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
      setItems([])
      dialogOpen.current = false
      cache.current.clear()
      void qc.invalidateQueries({ queryKey: ['words'] })
      void qc.invalidateQueries({ queryKey: ['topics'] })
      void qc.invalidateQueries({ queryKey: ['languages'] })
      void qc.invalidateQueries({ queryKey: ['learning-path', courseId, 'picker', 'word'] })
    } catch (cause) {
      if (id === request.current) setError(errorText(cause))
    } finally {
      if (id === request.current) setSaving(false)
    }
  }
  function closeCollection() {
    setItems([])
    setError('')
    dialogOpen.current = false
  }
  return (
    <>
      {selection && !selected && !items.length && !disabled && (
        <button
          type="button"
          className="reading-selection-button"
          style={{ left: selection.x, top: selection.y }}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => void explain(selection)}
        >
          {t('reading.explain')}
        </button>
      )}
      {selected && (
        <Modal
          title={t('reading.explain')}
          onClose={close}
          busy={saving}
          className="reading-dialog lexicon-dialog"
          maxWidth="max-w-xl"
          footer={
            candidate?.reliable && !candidate.existing_id && candidate.token ? (
              <div className="lexicon-dialog-actions">
                <button
                  className="btn-primary"
                  disabled={saving || busy}
                  onClick={() => void collect()}
                >
                  {saving && <span className="lexicon-spinner" aria-hidden="true" />}
                  {t(saving ? 'reading.preparingEntry' : 'reading.collect')}
                </button>
              </div>
            ) : undefined
          }
        >
          <div className="lexicon-selection">
            <blockquote className="reading-selected-quote" lang={target} dir="auto">
              {selected.selection}
            </blockquote>
            {candidate?.reliable && candidate.level && (
              <span className="lexicon-level">{candidate.level}</span>
            )}
          </div>
          {busy && (
            <div className="lexicon-loading" role="status">
              <span className="lexicon-spinner" aria-hidden="true" />
              <p>{t('reading.analyzing')}</p>
            </div>
          )}
          {error && (
            <div className="lexicon-notice is-error" role="alert">
              <span className="lexicon-notice-icon">
                <NavigationIcon name="info" />
              </span>
              <div>
                <p>{error}</p>
                {!candidate && (
                  <button
                    className="btn-secondary"
                    disabled={saving || busy}
                    onClick={() => void explain(selected)}
                  >
                    <NavigationIcon name="repeat" />
                    {t('insights.retry')}
                  </button>
                )}
              </div>
            </div>
          )}
          {candidate && (
            <>
              <p className="lexicon-explanation">{candidate.explanation}</p>
              {candidate.reliable && (
                <section className="reading-candidate lexicon-entry-preview">
                  {candidate.term.toLocaleLowerCase() !==
                    selected.selection.toLocaleLowerCase() && (
                    <h3 lang={target} dir="auto">
                      {candidate.term}
                    </h3>
                  )}
                  <p className="lexicon-meaning">{candidate.meaning}</p>
                  {candidate.usage && <p className="lexicon-usage">{candidate.usage}</p>}
                  {candidate.example && (
                    <div className="lexicon-example">
                      <blockquote lang={target} dir="auto">
                        {candidate.example}
                      </blockquote>
                      <p>{candidate.translation}</p>
                    </div>
                  )}
                </section>
              )}
              {candidate.existing_id && (
                <p className="lexicon-existing" role="status">
                  <NavigationIcon name="notebooks" />
                  {t('reading.existing')}
                </p>
              )}
            </>
          )}
        </Modal>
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
}
