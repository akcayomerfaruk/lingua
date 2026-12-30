import { visibleTop } from '../lib/menuPlacement'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readingApi, type ReadingCandidate, type ReadingSelection } from '../api/reading'
import { ExplanationDialog } from '../components/ExplanationDialog'
import { useCollection } from './useCollection'
import { watchSelection } from '../lib/watchSelection'

export function renderStudyPassage(passage: string, quote?: string) {
  const start = quote ? passage.indexOf(quote) : -1
  const end = start + (quote?.length ?? 0)
  let offset = 0
  return passage.split(/(\r?\n[ \t]*\r?\n)/u).map((part, index) => {
    const from = Math.max(0, start - offset)
    const to = Math.min(part.length, end - offset)
    offset += part.length
    if (index % 2) return <Fragment key={index}>{part}</Fragment>
    return (
      <p key={index}>
        {start >= 0 && from < to ? (
          <>
            {part.slice(0, from)}
            <mark tabIndex={-1}>{part.slice(from, to)}</mark>
            {part.slice(to)}
          </>
        ) : (
          part
        )}
      </p>
    )
  })
}

export function usePassageCollection(
  courseId: number,
  passage: string,
  targetCode: string | undefined,
  message: (error: unknown) => string,
  enabled = true,
) {
  const { t } = useTranslation()
  const collection = useCollection(courseId, targetCode)
  const [analysisBusy, setAnalysisBusy] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [selection, setSelection] = useState<(ReadingSelection & { x: number; y: number }) | null>(
    null,
  )
  const [analysisSelection, setAnalysisSelection] = useState<ReadingSelection | null>(null)
  const [candidate, setCandidate] = useState<ReadingCandidate | null>(null)
  const analysisRequest = useRef(0)
  const analysisCache = useRef(new Map<string, ReadingCandidate>())
  const passageRef = useRef<HTMLDivElement>(null)
  const invalidateAnalysis = useCallback(() => {
    analysisRequest.current++
    analysisCache.current.clear()
  }, [])
  useEffect(() => invalidateAnalysis, [courseId, passage, invalidateAnalysis])

  useEffect(() => {
    if (!enabled) return
    const capture = () => {
      const selected = window.getSelection()
      const p = passageRef.current
      if (!selected || !p || !selected.rangeCount || selected.isCollapsed) {
        setSelection(null)
        return
      }
      const range = selected.getRangeAt(0)
      if (!p.contains(range.startContainer) || !p.contains(range.endContainer)) {
        setSelection(null)
        return
      }
      const raw = range.cloneContents().textContent ?? ''
      const text = raw.trim()
      if (!text.trim() || Array.from(text).length > 500) {
        setSelection(null)
        return
      }
      const prefix = range.cloneRange()
      prefix.selectNodeContents(p)
      prefix.setEnd(range.startContainer, range.startOffset)
      const start =
        Array.from(prefix.cloneContents().textContent ?? '').length +
        Array.from(raw.match(/^\s*/u)?.[0] ?? '').length
      const rect = range.getBoundingClientRect()
      const buttonHeight = 36
      const gap = 20
      const highest = visibleTop() + 12
      const buttonTop =
        rect.top >= highest + buttonHeight + gap ? rect.top - buttonHeight - gap : rect.bottom + gap
      setSelection({
        selection: text,
        start,
        end: start + Array.from(text).length,
        x: Math.max(90, Math.min(window.innerWidth - 90, rect.left + rect.width / 2)),
        y: Math.max(highest, Math.min(window.innerHeight - buttonHeight - 12, buttonTop)),
      })
    }
    return watchSelection(capture, 160)
  }, [passage, enabled])

  async function explain(selected: ReadingSelection) {
    const request = ++analysisRequest.current
    const key = `${selected.start}:${selected.end}`
    const cached = analysisCache.current.get(key)
    setAnalysisSelection(selected)
    setAnalysisError('')
    setSelection(null)
    if (cached) {
      setCandidate(cached)
      setAnalysisBusy(false)
      return
    }
    setCandidate(null)
    setAnalysisBusy(true)
    try {
      const next = await readingApi.explain(courseId, passage, selected)
      if (request !== analysisRequest.current) return
      setCandidate(next)
      if (next.reliable) analysisCache.current.set(key, next)
    } catch (e) {
      if (request === analysisRequest.current) setAnalysisError(message(e))
    } finally {
      if (request === analysisRequest.current) setAnalysisBusy(false)
    }
  }
  function closeAnalysis() {
    analysisRequest.current++
    setAnalysisSelection(null)
    setCandidate(null)
    setAnalysisBusy(false)
    setSelection(null)
    window.getSelection()?.removeAllRanges()
  }

  const canCollect = candidate?.reliable && candidate.token && !candidate.existing_id
  const collected = !!candidate && collection.has(candidate)

  const controls = (
    <>
      {enabled && selection && !analysisSelection && (
        <button
          className="reading-selection-button"
          style={{ left: selection.x, top: selection.y }}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => void explain(selection)}
        >
          <svg
            aria-hidden="true"
            width="15"
            height="15"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M4 3.5h12v10H9l-4 3v-3H4z" />
            <path d="M7 7h6M7 10h4" />
          </svg>
          {t('reading.explain')}
        </button>
      )}
      {analysisSelection && (
        <ExplanationDialog
          selection={analysisSelection.selection}
          candidate={candidate}
          targetCode={targetCode}
          analyzing={analysisBusy}
          error={analysisError}
          collect={
            canCollect
              ? {
                  label: t(collected ? 'reading.collected' : 'reading.collectForReading'),
                  disabled: collected || collection.full,
                  onClick: () => {
                    collection.add(candidate)
                    closeAnalysis()
                  },
                }
              : undefined
          }
          onRetry={() => void explain(analysisSelection)}
          onClose={closeAnalysis}
        />
      )}
    </>
  )

  return { passageRef, collection, controls }
}
