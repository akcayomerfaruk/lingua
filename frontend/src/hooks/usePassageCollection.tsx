import { visibleTop } from '../lib/menuPlacement'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { readingApi, type ReadingCandidate, type ReadingSelection } from '../api/reading'
import { Modal } from '../components/Modal'
import { NavigationIcon } from '../components/NavigationIcon'
import { ReadingCollection } from '../components/ReadingCollection'
import { useNotebookSaveNotification } from './useNotebookSaveNotification'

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
  passage: string | undefined,
  targetCode: string | undefined,
  message: (error: unknown) => string,
  enabled = true,
) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const notifySaved = useNotebookSaveNotification()
  const [analysisBusy, setAnalysisBusy] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [selection, setSelection] = useState<(ReadingSelection & { x: number; y: number }) | null>(
    null,
  )
  const [analysisSelection, setAnalysisSelection] = useState<ReadingSelection | null>(null)
  const [candidate, setCandidate] = useState<ReadingCandidate | null>(null)
  const [collected, setCollected] = useState<ReadingCandidate[]>([])
  const [review, setReview] = useState(false)
  const analysisRequest = useRef(0)
  const analysisCache = useRef(new Map<string, ReadingCandidate>())
  const passageRef = useRef<HTMLDivElement>(null)
  const invalidateAnalysis = useCallback(() => {
    analysisRequest.current++
    analysisCache.current.clear()
  }, [])
  useEffect(() => invalidateAnalysis, [courseId, passage, invalidateAnalysis])

  function reset() {
    invalidateAnalysis()
    setCollected([])
    setReview(false)
    setSelection(null)
    setSaveError('')
  }

  useEffect(() => {
    if (!passage || !enabled) return
    let timer: ReturnType<typeof setTimeout>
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
    const changed = () => {
      clearTimeout(timer)
      timer = setTimeout(capture, 160)
    }
    document.addEventListener('selectionchange', changed)
    window.addEventListener('scroll', changed, true)
    window.addEventListener('resize', changed)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('selectionchange', changed)
      window.removeEventListener('scroll', changed, true)
      window.removeEventListener('resize', changed)
    }
  }, [passage, enabled])

  async function explain(selected: ReadingSelection) {
    if (!passage) return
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
    if (collecting) return
    analysisRequest.current++
    setAnalysisSelection(null)
    setCandidate(null)
    setAnalysisBusy(false)
    setSelection(null)
    window.getSelection()?.removeAllRanges()
  }

  const candidateKey = (c: ReadingCandidate) =>
    `${c.kind}|${c.term.trim().toLocaleLowerCase()}|${c.meaning.trim().toLocaleLowerCase()}|${c.kind === 'topic' ? c.description : ''}`
  const alreadyCollected = candidate
    ? collected.some((c) => candidateKey(c) === candidateKey(candidate))
    : false

  async function collect() {
    if (!candidate?.token || collecting) return
    setCollecting(true)
    setAnalysisError('')
    try {
      const prepared = await readingApi.prepare(courseId, candidate.token)
      setCollected((v) =>
        v.some((c) => candidateKey(c) === candidateKey(prepared)) ? v : [...v, prepared],
      )
      setAnalysisSelection(null)
      setCandidate(null)
      window.getSelection()?.removeAllRanges()
    } catch (e) {
      setAnalysisError(message(e))
    } finally {
      setCollecting(false)
    }
  }

  async function save(onSaved?: () => void) {
    if (!collected.length || saving) return
    setSaving(true)
    setSaveError('')
    try {
      const { added } = await readingApi.save(
        courseId,
        collected.map((c) => c.token!),
      )
      notifySaved(added)
      setCollected([])
      setReview(false)
      analysisCache.current.clear()
      void qc.invalidateQueries({ queryKey: ['languages', courseId] })
      void qc.invalidateQueries({ queryKey: ['words'] })
      void qc.invalidateQueries({ queryKey: ['topics', courseId] })
      onSaved?.()
    } catch (e) {
      setSaveError(message(e))
    } finally {
      setSaving(false)
    }
  }

  const selectedText = analysisSelection?.selection
    .trim()
    .replace(/[.!?…。！？]+$/u, '')
    .toLocaleLowerCase()
  const showSelectedText =
    !candidate?.reliable ||
    ![candidate.term, candidate.example].some(
      (text) =>
        text
          .trim()
          .replace(/[.!?…。！？]+$/u, '')
          .toLocaleLowerCase() === selectedText,
    )
  const canCollect = candidate?.reliable && candidate.token && !candidate.existing_id

  const button = (
    <button
      className="btn-secondary reading-collection-trigger"
      onClick={() => {
        setSaveError('')
        setReview(true)
      }}
    >
      <NavigationIcon name="notebooks" />
      {t('reading.reviewRecords')}
      <span className={collected.length ? 'has-items' : ''}>{collected.length}</span>
    </button>
  )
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
        <Modal
          title={t('reading.explain')}
          onClose={closeAnalysis}
          busy={collecting}
          maxWidth="max-w-xl"
          className="reading-dialog reading-explain-dialog"
          footer={
            canCollect ? (
              <div className="lexicon-dialog-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={collecting || alreadyCollected || collected.length >= 50}
                  onClick={() => void collect()}
                >
                  {collecting && <span className="lexicon-spinner" aria-hidden="true" />}
                  <span aria-live="polite">
                    {t(
                      collecting
                        ? 'reading.collecting'
                        : analysisError
                          ? 'insights.retry'
                          : alreadyCollected
                            ? 'reading.collected'
                            : 'reading.collectForReading',
                    )}
                  </span>
                </button>
              </div>
            ) : undefined
          }
        >
          {showSelectedText && (
            <blockquote className="reading-explain-selection" lang={targetCode} dir="auto">
              {analysisSelection.selection}
            </blockquote>
          )}
          {analysisBusy && (
            <p role="status" className="lexicon-loading">
              <span className="lexicon-spinner" aria-hidden="true" />
              {t('reading.analyzing')}
            </p>
          )}
          {analysisError && (
            <div role="alert" className="reading-error">
              <p>{analysisError}</p>
              {!canCollect && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void explain(analysisSelection)}
                >
                  {t('insights.retry')}
                </button>
              )}
            </div>
          )}
          {candidate && (
            <>
              {candidate.reliable ? (
                <article className="reading-explain-card">
                  <header className="reading-explain-meaning">
                    <div>
                      <h3 lang={candidate.kind === 'topic' ? undefined : targetCode} dir="auto">
                        {candidate.term}
                      </h3>
                      <p>{candidate.meaning}</p>
                    </div>
                    {candidate.level && <span className="lesson-level">{candidate.level}</span>}
                  </header>
                  <div className="reading-explain-notes">
                    {candidate.explanation.trim() !== candidate.meaning.trim() && (
                      <p>{candidate.explanation}</p>
                    )}
                    {(candidate.kind === 'topic' ? candidate.description : candidate.usage) && (
                      <section>
                        <h4>{t('reading.usage')}</h4>
                        <p>
                          {candidate.kind === 'topic' ? candidate.description : candidate.usage}
                        </p>
                      </section>
                    )}
                  </div>
                  <figure className="reading-explain-example">
                    <figcaption>{t('reading.sourceExample')}</figcaption>
                    <blockquote lang={targetCode} dir="auto">
                      {candidate.example}
                    </blockquote>
                    <p className="reading-muted">{candidate.translation}</p>
                  </figure>
                </article>
              ) : (
                <div className="reading-selection-guidance" role="status">
                  <p>
                    {t(
                      candidate.reason === 'incomplete_selection'
                        ? 'reading.incompleteSelection'
                        : 'reading.selectionUnclear',
                    )}
                  </p>
                  {candidate.explanation && <p>{candidate.explanation}</p>}
                  <button type="button" className="btn-secondary" onClick={closeAnalysis}>
                    {t('reading.selectAgain')}
                  </button>
                </div>
              )}
              {candidate.existing_id && (
                <p role="status" className="reading-muted">
                  {t('reading.existing')}
                </p>
              )}
            </>
          )}
        </Modal>
      )}
      {review && (
        <ReadingCollection
          items={collected}
          saving={saving}
          error={saveError}
          targetCode={targetCode}
          onClose={() => setReview(false)}
          onRemove={(index) => setCollected((v) => v.filter((_, i) => i !== index))}
          onSave={() => void save()}
        />
      )}
    </>
  )

  return {
    passageRef,
    count: collected.length,
    saving,
    saveError,
    setSaveError,
    save,
    reset,
    button,
    controls,
  }
}
