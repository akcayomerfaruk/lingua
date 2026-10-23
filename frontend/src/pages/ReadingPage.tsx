import { useCallback, Fragment, useEffect, useRef, useState } from 'react'
import { useBlocker, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Modal } from '../components/Modal'
import { ReadingSelect } from '../components/ReadingSelect'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { ApiError } from '../api/client'
import { readingApi, type ReadingCandidate, type ReadingKind, type ReadingQuestion, type ReadingResult, type ReadingSelection } from '../api/reading'
import '../reading.css'

const lengths = ['tiny', 'short', 'medium', 'long', 'extended']
const themes = ['auto', 'daily', 'science', 'fantasy', 'sport', 'cinema']
const formats = ['auto', 'story', 'article', 'news', 'dialogue', 'informative']
const levels = ['auto', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const kinds: ReadingKind[] = ['word', 'phrase', 'topic']

export function ReadingPage({courseId}: {courseId: number}) {
  const {t} = useTranslation()
  const {courseSlug} = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [entry, setEntry] = useState<'generate' | 'own'>('generate')
  const [own, setOwn] = useState('')
  const [scenario, setScenario] = useState('')
  const [level, setLevel] = useState('auto')
  const [length, setLength] = useState('medium')
  const [theme, setTheme] = useState('auto')
  const [format, setFormat] = useState('auto')
  const [source, setSource] = useState('free')
  const [wordMode, setWordMode] = useState('auto')
  const [topicMode, setTopicMode] = useState('auto')
  const [wordIds, setWordIds] = useState<number[]>([])
  const [topicIds, setTopicIds] = useState<number[]>([])
  const [customTopic, setCustomTopic] = useState(false)
  const [material, setMaterial] = useState<{title: string; passage: string; level?: string} | null>(null)
  const [questions, setQuestions] = useState<ReadingQuestion[]>([])
  const [questionToken, setQuestionToken] = useState('')
  const [answers, setAnswers] = useState<number[]>([])
  const [results, setResults] = useState<ReadingResult[]>([])
  const [showQuestions, setShowQuestions] = useState(false)
  const [busy, setBusy] = useState(false)
  const [questionBusy, setQuestionBusy] = useState(false)
  const [analysisBusy, setAnalysisBusy] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [questionError, setQuestionError] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [analysisKind, setAnalysisKind] = useState<ReadingKind | undefined>()
  const [saveError, setSaveError] = useState('')
  const [selection, setSelection] = useState<(ReadingSelection & {x: number; y: number}) | null>(null)
  const [analysisSelection, setAnalysisSelection] = useState<ReadingSelection | null>(null)
  const [candidate, setCandidate] = useState<ReadingCandidate | null>(null)
  const [collected, setCollected] = useState<ReadingCandidate[]>([])
  const [review, setReview] = useState(false)
  const [savedCount, setSavedCount] = useState(0)
  const passageRef = useRef<HTMLDivElement>(null)
  const questionRef = useRef<HTMLElement>(null)
  const runId = useRef(crypto.randomUUID())
  const finished = useRef(false)
  const blocker = useBlocker(() => collected.length > 0 || (!!material && !finished.current))
  async function finish() {
    setBusy(true); setError('')
    try {
      await readingApi.finish(courseId, runId.current)
      finished.current = true
      void qc.invalidateQueries({queryKey: ['languages', courseId]})
      navigate(`/languages/${courseSlug}/study`)
    } catch (e) {setError(message(e))} finally {setBusy(false)}
  }
  const message = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.code === 'reading_length_unmet') return t('reading.lengthFailed')
    if (e instanceof ApiError && e.code === 'reading_too_short') return t('reading.tooShort')
    if (e instanceof ApiError && e.code && t(`studio.errors.${e.code}`) !== `studio.errors.${e.code}`) return t(`studio.errors.${e.code}`)
    return t('studio.error')
  }, [t])

  useEffect(() => {
    if (!collected.length && !material) return
    const warn = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = ''}
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [collected.length, material])

  useEffect(() => {
    if (!material) return
    let timer: ReturnType<typeof setTimeout>
    const capture = () => {
      const selected = window.getSelection()
      const p = passageRef.current
      if (!selected || !p || !selected.rangeCount || selected.isCollapsed) {setSelection(null); return}
      const range = selected.getRangeAt(0)
      if (!p.contains(range.startContainer) || !p.contains(range.endContainer)) {setSelection(null); return}
      const text = range.cloneContents().textContent ?? ''
      if (!text.trim() || Array.from(text).length > 500) {setSelection(null); return}
      const prefix = range.cloneRange()
      prefix.selectNodeContents(p)
      prefix.setEnd(range.startContainer, range.startOffset)
      const start = Array.from(prefix.cloneContents().textContent ?? '').length
      const rect = range.getBoundingClientRect()
      const buttonHeight = 36
      const gap = 20
      const buttonTop = rect.top >= buttonHeight + gap + 12
        ? rect.top - buttonHeight - gap : rect.bottom + gap
      setSelection({selection: text, start, end: start + Array.from(text).length,
        x: Math.max(90, Math.min(window.innerWidth - 90, rect.left + rect.width / 2)),
        y: Math.max(12, Math.min(window.innerHeight - buttonHeight - 12, buttonTop))})
    }
    const changed = () => {clearTimeout(timer); timer = setTimeout(capture, 160)}
    document.addEventListener('selectionchange', changed)
    window.addEventListener('scroll', changed, true)
    window.addEventListener('resize', changed)
    return () => {clearTimeout(timer); document.removeEventListener('selectionchange', changed); window.removeEventListener('scroll', changed, true); window.removeEventListener('resize', changed)}
  }, [material])

  async function loadQuestions(passage: string) {
    setQuestionBusy(true); setQuestionError('')
    try {
      const response = await readingApi.questions(courseId, passage)
      setQuestions(response.questions); setQuestionToken(response.token)
    } catch (e) {setQuestionError(message(e))} finally {setQuestionBusy(false)}
  }

  async function start() {
    setBusy(true); setError('')
    try {
      const text = entry === 'own' ? {title: t('reading.ownTitle'), passage: own} : await readingApi.passage(courseId, {
        level, length, theme, format, source, topic: customTopic ? scenario : '', word_selection: wordMode, topic_selection: topicMode, word_ids: wordIds, topic_ids: topicIds,
      })
      setMaterial(text)
      window.scrollTo({top: 0, behavior: 'smooth'})
      void loadQuestions(text.passage)
    } catch (e) {setError(message(e))} finally {setBusy(false)}
  }

  async function explain(selected: ReadingSelection, kind?: ReadingKind) {
    if (!material) return
    setAnalysisKind(kind); setAnalysisSelection(selected); setCandidate(null); setAnalysisError(''); setAnalysisBusy(true); setSelection(null)
    try {setCandidate(await readingApi.explain(courseId, material.passage, selected, kind))}
    catch (e) {setAnalysisError(e instanceof ApiError && e.code === 'invalid_response' ? t('reading.selectionUnclear') : message(e))} finally {setAnalysisBusy(false)}
  }

  const candidateKey = (c: ReadingCandidate) => `${c.kind}|${c.term.trim().toLocaleLowerCase()}|${c.meaning.trim().toLocaleLowerCase()}|${c.kind === 'topic' ? c.description : ''}`
  const alreadyCollected = candidate ? collected.some(c => candidateKey(c) === candidateKey(candidate)) : false

  async function collect() {
    if (!candidate?.token || collecting) return
    setCollecting(true); setAnalysisError('')
    try {
      const prepared = await readingApi.prepare(courseId, candidate.token)
      setCollected(v => v.some(c => candidateKey(c) === candidateKey(prepared)) ? v : [...v, prepared])
      setAnalysisSelection(null); setCandidate(null); window.getSelection()?.removeAllRanges()
    } catch (e) {setAnalysisError(message(e))} finally {setCollecting(false)}
  }

  async function save(exit = false) {
    if (!collected.length || saving) return
    setSaving(true); setSaveError('')
    try {
      await readingApi.save(courseId, collected.map(c => c.token!))
      setSavedCount(n => n + collected.length); setCollected([]); setReview(false)
      void qc.invalidateQueries({queryKey: ['languages', courseId]})
      void qc.invalidateQueries({queryKey: ['topics', courseId]})
      if (exit && blocker.state === 'blocked') blocker.proceed()
    } catch (e) {setSaveError(message(e))} finally {setSaving(false)}
  }

  async function checkAnswers() {
    setQuestionBusy(true); setQuestionError('')
    try {setResults((await readingApi.answers(courseId, questionToken, answers)).results)}
    catch (e) {setQuestionError(message(e))} finally {setQuestionBusy(false)}
  }

  function field(name: string, value: string, set: (value: string) => void, choices: string[]) {
    return <ReadingSelect label={t(`reading.${name}`)} value={value} onChange={set} options={choices.map(x => ({value:x, label:levels.includes(x) && x !== 'auto' ? x : t(`reading.options.${x}`)}))}/>
  }

  const invalidNotebook = entry === 'generate' && source === 'notebook' && ((wordMode === 'none' && topicMode === 'none') || (wordMode === 'manual' && !wordIds.length) || (topicMode === 'manual' && !topicIds.length))

  return <div className="reading-page">
    <button className="studio-back" onClick={() => navigate(`/languages/${courseSlug}/study`)}>← {t('desk.study')}</button>
    {!material ? <>
      <header className="reading-header"><p className="notebook-eyebrow">{t('reading.eyebrow')}</p><h1 className="desk-title">{t('studio.modes.reading')}</h1><p>{t('reading.intro')}</p></header>
      <div className="reading-entry" role="group" aria-label={t('reading.chooseEntry')}>
        {(['generate', 'own'] as const).map(x => <button key={x} className={entry === x ? 'is-active' : ''} aria-pressed={entry === x} disabled={busy} onClick={() => setEntry(x)}><span aria-hidden="true">{x === 'generate' ? '✦' : '¶'}</span><strong>{t(`reading.${x}`)}</strong><small>{t(`reading.${x}Hint`)}</small></button>)}
      </div>
      <section className="reading-setup" aria-busy={busy}>
        <fieldset disabled={busy}>
          {entry === 'own' ? <div className="reading-own-entry"><label className="reading-own-paper"><span className="reading-own-heading">{t('reading.paste')}</span><textarea className="reading-own-text" rows={9} maxLength={15000} value={own} onChange={e => setOwn(e.target.value)} placeholder={t('reading.pasteHint')}/></label><small>{t('reading.exactText')}</small></div> : <>
            <section className="reading-topic-choice" aria-label={t('reading.topic')}>
              <div className="reading-topic-heading"><span>{t('reading.topic')}</span><div className="reading-topic-modes" role="group" aria-label={t('reading.topic')}>
                <button type="button" aria-pressed={!customTopic} className={!customTopic ? 'is-active' : ''} onClick={() => setCustomTopic(false)}>{t('reading.topicAutomatic')}</button>
                <button type="button" aria-pressed={customTopic} aria-controls="reading-custom-topic" className={customTopic ? 'is-active' : ''} onClick={() => setCustomTopic(true)}>{t('reading.topicCustom')}</button>
              </div></div>
              {customTopic && <input id="reading-custom-topic" className="reading-topic-input" aria-label={t('reading.topic')} value={scenario} maxLength={500} onChange={e => setScenario(e.target.value)} placeholder={t('reading.topicPlaceholder')}/>}
            </section>
            <div className="reading-settings-grid">{field('level', level, setLevel, levels)}{field('theme', theme, setTheme, themes)}{field('format', format, setFormat, formats)}</div>
            <div className="reading-field"><span>{t('reading.length')}</span><div className="reading-lengths" role="group" aria-label={t('reading.length')}>{lengths.map(x => <button key={x} className={length === x ? 'is-active' : ''} aria-pressed={length === x} onClick={() => setLength(x)}>{t(`reading.options.${x}`)}<small>{t(`reading.ranges.${x}`)}</small></button>)}</div></div>
            <ReadingNotebookSources courseId={courseId} source={source} setSource={setSource} wordMode={wordMode} setWordMode={setWordMode} topicMode={topicMode} setTopicMode={setTopicMode} wordIds={wordIds} setWordIds={setWordIds} topicIds={topicIds} setTopicIds={setTopicIds}/>
            {invalidNotebook && <p className="reading-muted">{t('reading.notebookRequired')}</p>}
          </>}
        </fieldset>
        {error && <p role="alert" className="reading-error">{error}</p>}
        <footer className="reading-setup-footer"><button className="btn-primary" disabled={busy || invalidNotebook || (entry === 'own' && !own.trim())} onClick={() => void start()}>{t(busy ? 'reading.preparing' : 'reading.start')} <span aria-hidden="true">→</span></button></footer>
      </section>
    </> : <>
      <p className="studio-note">{t('reliability.readingTransientHint')}</p><div className="reading-toolbar"><span className="notebook-eyebrow">{t('reading.eyebrow')}{material.level ? ` · ${material.level}` : ''}</span><div><button className="btn-secondary" onClick={() => setReview(true)}>{t('reading.collection', {count: collected.length})}</button><button className="btn-ghost" disabled={busy} onClick={() => void finish()}>{t('reading.finish')}</button></div></div>
      <article className="reading-paper"><header><p className="notebook-eyebrow">{t('reading.readAtYourPace')}</p><h1>{material.title}</h1><p className="reading-selection-hint" id="reading-selection-hint">{t('reading.selectionHint')}</p></header><div className="reading-passage" ref={passageRef} tabIndex={0} aria-describedby="reading-selection-hint">{material.passage.split(/(\r?\n[ \t]*\r?\n)/u).map((part, index) => index % 2 ? <Fragment key={index}>{part}</Fragment> : <p key={index}>{part}</p>)}</div><footer><span>{t('reading.wordCount', {count: material.passage.trim().split(/\s+/u).length})}</span><button className="btn-secondary" aria-expanded={showQuestions} aria-controls="reading-questions" onClick={() => {setShowQuestions(v => !v); if (!showQuestions) setTimeout(() => questionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}), 50)}}>{t(showQuestions ? 'reading.hideQuestions' : 'reading.showQuestions')}</button></footer></article>
      {savedCount > 0 && <p role="status" className="reading-saved">{t('reading.saved', {count: savedCount})}</p>}
      {questionBusy && !questions.length && <p role="status" className="reading-muted">{t('reading.preparingQuestions')}</p>}
      {questionError && <div className="reading-error" role="alert"><p>{questionError}</p><button className="btn-secondary" disabled={questionBusy} onClick={() => void (questions.length ? checkAnswers() : loadQuestions(material.passage))}>{t('insights.retry')}</button></div>}
      {showQuestions && <section id="reading-questions" ref={questionRef} className="reading-questions"><header><h2>{t('reading.questions')}</h2><p>{t('reading.questionsOptional')}</p></header>{questions.map((q, index) => <fieldset key={index} className="reading-question" disabled={questionBusy || results.length > 0}><legend><span>{String(index + 1).padStart(2, '0')}</span>{q.question}</legend>{q.options.map((option, i) => <label className={`${answers[index] === i ? 'is-selected' : ''} ${results[index]?.answer === i ? 'is-correct' : ''}`} key={i}><input type="radio" name={`reading-q-${index}`} checked={answers[index] === i} onChange={() => setAnswers(v => {const next = [...v]; next[index] = i; return next})}/>{option}</label>)}{results[index] && <div className="reading-question-feedback"><strong>{t(results[index].correct ? 'reading.correct' : 'reading.incorrect')}</strong><p>{results[index].explanation}</p><blockquote>{results[index].evidence}</blockquote></div>}</fieldset>)}{questions.length > 0 && !results.length && <button className="btn-primary" disabled={questionBusy || questions.some((_, i) => answers[i] === undefined)} onClick={() => void checkAnswers()}>{t('reading.check')}</button>}{results.length > 0 && <p role="status">{t('reading.score', {count: results.filter(x => x.correct).length})}</p>}</section>}
      {selection && !analysisSelection && <button className="reading-selection-button" style={{left: selection.x, top: selection.y}} onPointerDown={e => e.preventDefault()} onClick={() => void explain(selection)}><svg aria-hidden="true" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 3.5h12v10H9l-4 3v-3H4z"/><path d="M7 7h6M7 10h4"/></svg>{t('reading.explain')}</button>}
    </>}
    {analysisSelection && <Modal title={t('reading.explain')} onClose={() => {if (!analysisBusy && !collecting) {setAnalysisSelection(null); setCandidate(null)}}} maxWidth="max-w-xl" className="reading-dialog"><blockquote className="reading-selected-quote">{analysisSelection.selection}</blockquote>
      {analysisBusy && <p role="status" className="reading-analysis-loading">{t('reading.analyzing')}</p>}
      {!analysisBusy && <div className="reading-classification" role="group" aria-label={t('reading.classification')}>{kinds.map(kind => <button key={kind} disabled={collecting} className={(candidate?.kind ?? analysisKind) === kind ? 'is-active' : ''} aria-pressed={(candidate?.kind ?? analysisKind) === kind} onClick={() => {if (kind !== (candidate?.kind ?? analysisKind)) void explain(analysisSelection, kind)}}>{t(`reading.kinds.${kind}`)}</button>)}</div>}
      {analysisError && <div role="alert"><p className="reading-error">{analysisError}</p><button className="btn-secondary" onClick={() => void explain(analysisSelection, analysisKind)}>{t('insights.retry')}</button></div>}
      {candidate && <>
        {candidate.reliable ? <><p className="reading-explanation">{candidate.explanation}</p><div className="reading-candidate"><div><h3>{candidate.term}</h3><span>{candidate.level}</span></div><p>{candidate.meaning}</p>{candidate.kind === 'topic' && <p>{candidate.description}</p>}{candidate.details && <details><summary>{t('reading.pronunciation')}</summary><p>{candidate.details.phonetic} · {candidate.details.phonetic_native}</p><p>{candidate.details.pronunciation_note_native}</p></details>}<blockquote>{candidate.example}<small>{candidate.translation}</small></blockquote></div></> : <div className="reading-selection-guidance" role="status"><p>{t(candidate.reason === 'incomplete_selection' ? 'reading.incompleteSelection' : candidate.reason === 'kind_mismatch' ? 'reading.kindMismatch' : 'reading.selectionUnclear')}</p>{candidate.explanation && <p>{candidate.explanation}</p>}<button className="btn-secondary" onClick={() => {setAnalysisSelection(null); setCandidate(null); window.getSelection()?.removeAllRanges()}}>{t('reading.selectAgain')}</button></div>}
        {candidate.existing_id ? <p role="status" className="reading-muted">{t('reading.existing')}</p> : candidate.reliable && candidate.token ? <><p className="reading-muted">{t('reading.collectHint')}</p><button className="btn-primary" disabled={collecting || alreadyCollected || collected.length >= 50} onClick={() => void collect()}>{t(collecting ? 'reading.preparingEntry' : alreadyCollected ? 'reading.collected' : 'reading.collect')}</button></> : null}
      </>}
    </Modal>}
    {review && <Modal title={t('reading.reviewCollection')} onClose={() => {if (!saving) setReview(false)}} maxWidth="max-w-2xl" className="reading-dialog"><p className="reading-muted">{t('reading.reviewHint')}</p>{!collected.length && <p>{t('reading.collectionEmpty')}</p>}<ul className="reading-collected-list">{collected.map((c, i) => <li key={candidateKey(c)}><div><span className="notebook-eyebrow">{t(`reading.kinds.${c.kind}`)} · {c.level}</span><h3>{c.term}</h3><p>{c.meaning}</p><details><summary>{t('reading.details')}</summary>{c.kind === 'topic' ? <p>{c.description}</p> : <><p>{c.details?.phonetic} · {c.details?.phonetic_native}</p><p>{c.details?.pronunciation_note_native}</p></>}<blockquote>{c.example}<small>{c.translation}</small></blockquote></details></div><button className="btn-icon" aria-label={t('reading.remove', {term: c.term})} disabled={saving} onClick={() => setCollected(v => v.filter((_, n) => n !== i))}>×</button></li>)}</ul>{saveError && <p role="alert" className="reading-error">{saveError}</p>}<button className="btn-primary" disabled={!collected.length || saving} onClick={() => void save()}>{t(saving ? 'common.loading' : 'reading.saveNotebook')}</button></Modal>}
    {blocker.state === 'blocked' && <Modal title={t('reading.unsavedTitle')} onClose={() => {if (!saving) blocker.reset()}} className="reading-dialog"><p>{collected.length ? t('reading.unsavedHint', {count: collected.length}) : t('reliability.leaveHint')}</p>{saveError && <p role="alert" className="reading-error">{saveError}</p>}<div className="reading-exit-actions">{collected.length > 0 && <button className="btn-primary" disabled={saving} onClick={() => void save(true)}>{t('reading.saveNotebook')}</button>}<button className="btn-secondary" disabled={saving} onClick={() => {setCollected([]); blocker.proceed()}}>{t('reading.discardExit')}</button><button className="btn-ghost" disabled={saving} onClick={() => blocker.reset()}>{t('reading.return')}</button></div></Modal>}
  </div>
}
