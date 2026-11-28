import { StudyBackControl } from '../components/StudyBackControl'
import { useCallback, Fragment, useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Modal } from '../components/Modal'
import { ReadingSelect } from '../components/ReadingSelect'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { ReadingCollection } from '../components/ReadingCollection'
import { NavigationIcon } from '../components/NavigationIcon'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { ApiError } from '../api/client'
import { readingApi, type ArchivedReading, type ReadingCandidate, type ReadingKind, type ReadingQuestion, type ReadingResult, type ReadingSelection } from '../api/reading'
import '../reading.css'

const lengths = ['tiny', 'short', 'medium', 'long', 'extended']
const themes = ['auto', 'daily', 'science', 'fantasy', 'sport', 'cinema']
const formats = ['auto', 'story', 'article', 'news', 'dialogue', 'informative']
const levels = ['auto', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const destinations: ReadingKind[] = ['word', 'topic']
const destination = (kind:ReadingKind) => kind === 'topic' ? 'topic' : 'word'

export function ReadingPage({courseId, archive, historyUrl}: {courseId:number; archive?:ArchivedReading; historyUrl?:string}) {
  const {t,i18n} = useTranslation()
  const course = useCurrentCourse()
  const targetCode = course?.target_language.code
  const {courseSlug} = useParams()
  const studyUrl = `/languages/${courseSlug}/study`
  const archiveUrl = historyUrl ?? `${studyUrl}/reading/history`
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
  const [material, setMaterial] = useState<{title: string; passage: string; level?: string | null} | null>(archive ?? null)
  const [questions, setQuestions] = useState<ReadingQuestion[]>(archive?.questions ?? [])
  const [questionToken, setQuestionToken] = useState('')
  const [answers, setAnswers] = useState<(number | null)[]>(archive?.selections ?? [])
  const [results, setResults] = useState<ReadingResult[]>(archive?.results ?? [])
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
  const [finishPending, setFinishPending] = useState(false)
  const [keepReading, setKeepReading] = useState(false)
  const analysisRequest = useRef(0)
  const analysisCache = useRef(new Map<string,ReadingCandidate>())
  const leaving = useRef(false)
  const passageRef = useRef<HTMLDivElement>(null)
  const questionRef = useRef<HTMLElement>(null)
  const runId = useRef(crypto.randomUUID())
  const finished = useRef(false)
  const hasDraft = archive ? !results.length && answers.some((value,index)=>value != null && value !== archive.selections[index])
    : !!(material || own.trim() || scenario.trim())
  const shouldWarn = collected.length > 0 || hasDraft
  const blocker = useBlocker(() => !leaving.current && !finished.current && shouldWarn)
  useEffect(() => () => {analysisRequest.current++; analysisCache.current.clear()}, [courseId])
  function requestFinish() {
    setError(''); setSaveError(''); setFinishPending(true)
  }
  async function finish() {
    if (!material || busy) return
    setBusy(true); setError('')
    try {
      const response = await readingApi.finish(courseId, runId.current, keepReading ? {
        ...material,
        level:material.level ?? undefined,
        source:entry,
        question_token:questionToken || undefined,
        selections:Array.from(answers, value=>value ?? null),
        graded:results.length > 0,
      } : undefined)
      if (keepReading && !response?.archived) {
        setError(t('reading.history.saveError'))
        return
      }
      finished.current = true
      leaving.current = true
      setCollected([])
      void qc.invalidateQueries({queryKey: ['languages', courseId]})
      if (keepReading) void qc.invalidateQueries({queryKey:['reading-history',courseId]})
      navigate(keepReading ? archiveUrl : studyUrl)
    } catch (e) {setError(message(e))} finally {setBusy(false)}
  }
  async function saveAndFinish() {
    if (await save()) await finish()
  }
  const message = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.code === 'reading_length_unmet') return t('reading.lengthFailed')
    if (e instanceof ApiError && e.code === 'reading_too_short') return t('reading.tooShort')
    if (e instanceof ApiError && e.code && t(`studio.errors.${e.code}`) !== `studio.errors.${e.code}`) return t(`studio.errors.${e.code}`)
    return t('studio.error')
  }, [t])

  useEffect(() => {
    if (!shouldWarn) return
    const warn = (event: BeforeUnloadEvent) => {if (!finished.current) {event.preventDefault(); event.returnValue = ''}}
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [shouldWarn])

  useEffect(() => {
    if (!material) return
    let timer: ReturnType<typeof setTimeout>
    const capture = () => {
      const selected = window.getSelection()
      const p = passageRef.current
      if (!selected || !p || !selected.rangeCount || selected.isCollapsed) {setSelection(null); return}
      const range = selected.getRangeAt(0)
      if (!p.contains(range.startContainer) || !p.contains(range.endContainer)) {setSelection(null); return}
      const raw = range.cloneContents().textContent ?? ''
      const text = raw.trim()
      if (!text.trim() || Array.from(text).length > 500) {setSelection(null); return}
      const prefix = range.cloneRange()
      prefix.selectNodeContents(p)
      prefix.setEnd(range.startContainer, range.startOffset)
      const start = Array.from(prefix.cloneContents().textContent ?? '').length + Array.from(raw.match(/^\s*/u)?.[0] ?? '').length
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
    const request = ++analysisRequest.current
    const key = `${courseId}|${material.passage}|${selected.start}:${selected.end}|`
    const sameSelection = analysisSelection?.start === selected.start && analysisSelection?.end === selected.end
    const cached = analysisCache.current.get(key + (kind ?? 'auto'))
    setAnalysisKind(kind); setAnalysisSelection(selected); setAnalysisError(''); setSelection(null)
    if (cached) {setCandidate(cached); setAnalysisBusy(false); return}
    if (!sameSelection) setCandidate(null)
    setAnalysisBusy(true)
    try {
      const next = await readingApi.explain(courseId, material.passage, selected, kind)
      if (request !== analysisRequest.current) return
      setCandidate(next)
      if (next.reliable) {
        analysisCache.current.set(key + (kind ?? 'auto'),next)
        analysisCache.current.set(key + destination(next.kind),next)
      }
    } catch (e) {if (request === analysisRequest.current) setAnalysisError(message(e))}
    finally {if (request === analysisRequest.current) setAnalysisBusy(false)}
  }
  function closeAnalysis() {
    if (collecting) return
    analysisRequest.current++
    setAnalysisSelection(null); setCandidate(null); setAnalysisBusy(false); setSelection(null)
    window.getSelection()?.removeAllRanges()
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
      analysisCache.current.clear()
      void qc.invalidateQueries({queryKey: ['languages', courseId]})
      void qc.invalidateQueries({queryKey: ['topics', courseId]})
      if (exit && blocker.state === 'blocked') blocker.proceed()
      return true
    } catch (e) {setSaveError(message(e)); return false} finally {setSaving(false)}
  }

  async function checkAnswers() {
    setQuestionBusy(true); setQuestionError('')
    try {
      const response = archive
        ? await readingApi.answerHistory(courseId,archive.run_id,answers)
        : await readingApi.answers(courseId, questionToken, answers)
      setResults(response.results)
      setAnswers(response.results.map(result=>result.selected))
      if (archive) {
        qc.setQueryData(['reading-archive',courseId,archive.run_id],{...archive,results:response.results,selections:response.results.map(result=>result.selected)})
        void qc.invalidateQueries({queryKey:['reading-history',courseId]})
      }
    }
    catch (e) {setQuestionError(message(e))} finally {setQuestionBusy(false)}
  }

  function showEvidence(evidence:string) {
    const root = passageRef.current
    const start = root?.textContent?.indexOf(evidence) ?? -1
    if (!root || start < 0) return
    root.focus({preventScroll:true})
    const range = document.createRange()
    const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
    let offset = 0
    let started = false
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const end = offset + (node.textContent?.length ?? 0)
      if (!started && start < end) {range.setStart(node,start-offset); started = true}
      if (started && start + evidence.length <= end) {range.setEnd(node,start+evidence.length-offset); break}
      offset = end
    }
    window.getSelection()?.removeAllRanges(); window.getSelection()?.addRange(range)
    root.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',block:'center'})
  }

  function field(name: string, value: string, set: (value: string) => void, choices: string[]) {
    return <ReadingSelect label={t(`reading.${name}`)} value={value} onChange={set} options={choices.map(x => ({value:x, label:levels.includes(x) && x !== 'auto' ? x : t(`reading.options.${x}`)}))}/>
  }

  const invalidNotebook = entry === 'generate' && source === 'notebook' && ((wordMode === 'none' && topicMode === 'none') || (wordMode === 'manual' && !wordIds.length) || (topicMode === 'manual' && !topicIds.length))

  return <div className="reading-page">
    <StudyBackControl to={archive ? archiveUrl : studyUrl}/>
    {!material ? <>
      <header className="reading-header reading-history-header">
        <div><p className="notebook-eyebrow">{t('reading.eyebrow')}</p><h1 className="desk-title">{t('studio.modes.reading')}</h1><p>{t('reading.intro')}</p></div>
        <Link className="btn-secondary" to={archiveUrl}><NavigationIcon name="notebooks"/>{t('reading.history.title')}</Link>
      </header>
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
      {!archive && <p className="studio-note">{t('reliability.readingTransientHint')}</p>}
      <div className="reading-toolbar">
        <span className="notebook-eyebrow">{archive
          ? <time dateTime={archive.finished_at}>{new Intl.DateTimeFormat(i18n.resolvedLanguage,{dateStyle:'medium'}).format(new Date(archive.finished_at))}</time>
          : t('reading.eyebrow')}{material.level ? ` · ${material.level}` : ''}</span>
        <div><button className="btn-secondary" onClick={() => setReview(true)}>{t('reading.collection', {count: collected.length})}</button>
        {!archive && <button className="btn-ghost" disabled={busy} onClick={requestFinish}>{t('reading.finish')}</button>}</div>
      </div>
      <article className="reading-paper"><header><p className="notebook-eyebrow">{t('reading.readAtYourPace')}</p><h1 lang={entry === 'own' ? undefined : targetCode}>{material.title}</h1><p className="reading-selection-hint" id="reading-selection-hint">{t('reading.selectionHint')}</p></header><div className="reading-passage" lang={targetCode} dir="auto" ref={passageRef} tabIndex={0} aria-describedby="reading-selection-hint">{material.passage.split(/(\r?\n[ \t]*\r?\n)/u).map((part, index) => index % 2 ? <Fragment key={index}>{part}</Fragment> : <p key={index}>{part}</p>)}</div><footer><span>{t('reading.wordCount', {count: material.passage.trim().split(/\s+/u).length})}</span>{(!archive || questions.length > 0) && <button className="btn-secondary" aria-expanded={showQuestions} aria-controls="reading-questions" onClick={() => {setShowQuestions(v => !v); if (!showQuestions) setTimeout(() => questionRef.current?.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start'}), 50)}}>{t(showQuestions ? 'reading.hideQuestions' : 'reading.showQuestions')}</button>}</footer></article>
      {savedCount > 0 && <p role="status" className="reading-saved">{t('reading.saved', {count: savedCount})}</p>}
      {questionBusy && !questions.length && <p role="status" className="reading-muted">{t('reading.preparingQuestions')}</p>}
      {questionError && <div className="reading-error" role="alert"><p>{questionError}</p><button className="btn-secondary" disabled={questionBusy} onClick={() => void (questions.length ? checkAnswers() : loadQuestions(material.passage))}>{t('insights.retry')}</button></div>}
      {showQuestions && <section id="reading-questions" ref={questionRef} className="reading-questions" aria-busy={questionBusy}>
        <header><h2>{t('reading.questions')}</h2><p>{t('reading.questionsOptional')}</p></header>
        {questions.map((q,index)=><fieldset key={index} className="reading-question">
          <legend lang={targetCode}><span>{String(index+1).padStart(2,'0')}</span>{q.question}</legend>
          {q.options.map((option,i)=>{
            const result = results[index]
            const selected = answers[index] === i
            const correct = result?.answer === i
            return <label className={`${selected ? 'is-selected' : ''} ${correct ? 'is-correct' : ''} ${result && selected && !correct ? 'is-wrong' : ''}`} key={i}>
              <input type="radio" disabled={questionBusy || results.length > 0} name={`reading-q-${index}`} checked={selected} onChange={()=>setAnswers(v=>{const next=[...v]; next[index]=i; return next})}/>
              <span lang={targetCode} dir="auto">{option}</span>
              {result && (selected || correct) && <small className="reading-answer-label">{t(correct ? 'reading.correctAnswer' : 'reading.yourAnswer')}</small>}
            </label>
          })}
          {results[index] && <div className="reading-question-feedback"><strong>{t(results[index].correct ? 'reading.correct' : 'reading.incorrect')}</strong><p>{results[index].explanation}</p><blockquote lang={targetCode} dir="auto">{results[index].evidence}</blockquote><button type="button" className="btn-ghost reading-evidence" onClick={()=>showEvidence(results[index].evidence)}>{t('reading.showEvidence')}</button></div>}
        </fieldset>)}
        {questions.length > 0 && !results.length && <button className="btn-primary" disabled={questionBusy || questions.some((_,i)=>answers[i]==null)} onClick={()=>void checkAnswers()}>{t('reading.check')}</button>}
        {results.length > 0 && <p role="status">{t('reading.score',{count:results.filter(x=>x.correct).length})}</p>}
      </section>}
      {selection && !analysisSelection && <button className="reading-selection-button" style={{left: selection.x, top: selection.y}} onPointerDown={e => e.preventDefault()} onClick={() => void explain(selection)}><svg aria-hidden="true" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 3.5h12v10H9l-4 3v-3H4z"/><path d="M7 7h6M7 10h4"/></svg>{t('reading.explain')}</button>}
    </>}
    {analysisSelection && <Modal title={t('reading.explain')} onClose={closeAnalysis} busy={collecting} maxWidth="max-w-xl" className="reading-dialog"><blockquote className="reading-selected-quote" lang={targetCode} dir="auto">{analysisSelection.selection}</blockquote>
      {analysisBusy && <p role="status" className="reading-analysis-loading">{t('reading.analyzing')}</p>}
      <div className="reading-classification" role="group" aria-label={t('reading.classification')}>{destinations.map(kind => <button key={kind} disabled={collecting} className={(analysisKind ?? (candidate ? destination(candidate.kind) : undefined)) === kind ? 'is-active' : ''} aria-pressed={(analysisKind ?? (candidate ? destination(candidate.kind) : undefined)) === kind} onClick={() => {if (kind !== (analysisKind ?? (candidate ? destination(candidate.kind) : undefined))) void explain(analysisSelection, kind)}}>{t(`reading.destinations.${kind}`)}</button>)}</div>
      {analysisError && <div role="alert"><p className="reading-error">{analysisError}</p><button className="btn-secondary" onClick={() => void explain(analysisSelection, analysisKind)}>{t('insights.retry')}</button></div>}
      {candidate && <>
        {candidate.reliable ? <div className="reading-analysis-content"><p className="reading-muted">{t(`reading.kinds.${candidate.kind}`)} · {t('reading.destinationHint',{notebook:t(`reading.destinations.${destination(candidate.kind)}`)})}</p>
          {analysisKind && destination(candidate.kind) !== analysisKind && <p role="status" className="reading-muted">{t('reading.previousExplanation')}</p>}
          <section><h3>{t('reading.contextMeaning')}</h3><p className="reading-explanation">{candidate.explanation}</p></section>
          <div className="reading-candidate"><div><h3 lang={targetCode} dir="auto">{candidate.term}</h3><span>{candidate.level}</span></div><p>{candidate.meaning}</p>
            {(candidate.usage || candidate.kind === 'topic') && <section><h4>{t('reading.usage')}</h4><p>{candidate.kind === 'topic' ? candidate.description : candidate.usage}</p></section>}
            <h4>{t('reading.sourceExample')}</h4><blockquote lang={targetCode} dir="auto">{candidate.example}</blockquote><p className="reading-muted">{candidate.translation}</p>
          </div></div> : <div className="reading-selection-guidance" role="status"><p>{t(candidate.reason === 'incomplete_selection' ? 'reading.incompleteSelection' : candidate.reason === 'unsupported_kind' || candidate.reason === 'kind_mismatch' ? 'reading.kindMismatch' : 'reading.selectionUnclear')}</p>{candidate.explanation && <p>{candidate.explanation}</p>}<button className="btn-secondary" onClick={closeAnalysis}>{t('reading.selectAgain')}</button></div>}
        {candidate.existing_id ? <p role="status" className="reading-muted">{t('reading.existing')}</p> : candidate.reliable && candidate.token ? <><p className="reading-muted">{t('reading.collectHint')}</p><button className="btn-primary" disabled={analysisBusy || collecting || alreadyCollected || collected.length >= 50 || !!analysisKind && destination(candidate.kind) !== analysisKind} onClick={() => void collect()}>{t(collecting ? 'reading.preparingEntry' : alreadyCollected ? 'reading.collected' : 'reading.collect')}</button></> : null}
      </>}
    </Modal>}
    {review && <ReadingCollection items={collected} saving={saving} error={saveError} targetCode={targetCode} onClose={()=>setReview(false)} onRemove={index=>setCollected(v=>v.filter((_,i)=>i!==index))} onSave={()=>void save()} onRevise={async(index,changes)=>{
      try {const next = await readingApi.revise(courseId,collected[index].token!,changes); setCollected(v=>v.map((item,i)=>i === index ? next : item))}
      catch(cause) {throw new Error(message(cause),{cause})}
    }}/>}
    {finishPending && <Modal title={t('reading.finish')} onClose={()=>setFinishPending(false)} busy={busy || saving} className="reading-dialog">
      <label className="reading-archive-option">
        <input type="checkbox" checked={keepReading} disabled={busy || saving} onChange={event=>setKeepReading(event.target.checked)}/>
        <span><strong>{t('reading.history.keep')}</strong><small>{t('reading.history.keepHint')}</small></span>
      </label>
      {collected.length > 0 && <p className="reading-finish-note">{t('reading.unsavedHint',{count:collected.length})}</p>}
      {(saveError || error) && <p role="alert" className="reading-error">{saveError || error}</p>}
      <div className="reading-exit-actions">
        {collected.length > 0 && <button className="btn-primary" disabled={busy || saving} onClick={()=>void saveAndFinish()}>{t('reading.saveAndFinish')}</button>}
        <button className={collected.length ? 'btn-secondary' : 'btn-primary'} disabled={busy || saving} onClick={()=>void finish()}>
          {t(collected.length ? 'reading.discardAndFinish' : 'reading.history.finishAction')}
        </button>
        <button className="btn-ghost" disabled={busy || saving} onClick={()=>setFinishPending(false)}>{t('reading.return')}</button>
      </div>
    </Modal>}
    {blocker.state === 'blocked' && <Modal title={t(collected.length ? 'reading.unsavedTitle' : 'reliability.discardDraft')} onClose={() => {if (!saving) blocker.reset()}} className="reading-dialog"><p>{collected.length ? t('reading.unsavedHint', {count: collected.length}) : t(material ? 'reliability.leaveHint' : 'reliability.unsaved')}</p>{saveError && <p role="alert" className="reading-error">{saveError}</p>}<div className="reading-exit-actions">{collected.length > 0 && <button className="btn-primary" disabled={saving} onClick={() => void save(true)}>{t('reading.saveNotebook')}</button>}<button className="btn-secondary" disabled={saving} onClick={() => {setCollected([]); blocker.proceed()}}>{t('reading.discardExit')}</button><button className="btn-ghost" disabled={saving} onClick={() => blocker.reset()}>{t('reading.return')}</button></div></Modal>}
  </div>
}
