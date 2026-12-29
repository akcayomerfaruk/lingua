import { visibleTop } from '../lib/menuPlacement'
import { useEffect, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useLexicon, type LexiconSource, type Lookup } from '../hooks/useLexicon'
import { watchSelection } from '../lib/watchSelection'

type Selection = Lookup & { x: number; y: number }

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
  const [selection, setSelection] = useState<Selection | null>(null)
  const { explain, dialogs, open } = useLexicon(courseId, target)
  useEffect(() => {
    function capture() {
      if (open || disabled) {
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
    return watchSelection(capture, 120)
  }, [container, disabled, marker, open, sourceOf])
  return (
    <>
      {selection && !open && !disabled && (
        <button
          type="button"
          className="reading-selection-button"
          style={{ left: selection.x, top: selection.y }}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            setSelection(null)
            void explain(selection)
          }}
        >
          {t('reading.explain')}
        </button>
      )}
      {dialogs}
    </>
  )
}
