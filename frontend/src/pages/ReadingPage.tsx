import { StudyBackControl } from '../components/StudyBackControl'
import { StudyPageHeading } from '../components/StudyPageHeading'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Modal } from '../components/Modal'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { StudyQuestions, type QuestionChecks } from '../components/StudyQuestions'
import { StudyDisclosure } from '../components/StudyDisclosure'
import { OwnPassageFields, PassageSettings, PassageSourceTabs } from '../components/PassageEntry'
import { NavigationIcon } from '../components/NavigationIcon'
import { BackControl } from '../components/BackControl'
import { renderStudyPassage, usePassageCollection } from '../hooks/usePassageCollection'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { ApiError } from '../api/client'
import { readingApi, type ArchivedReading, type ReadingResult } from '../api/reading'
import '../reading.css'

const lengths = ['tiny', 'short', 'medium', 'long', 'extended']
type ReadingPreparation = {
  text?: { title: string; passage: string; level?: string }
  questionToken?: string
}
const scrollBehavior = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'

function putAt<T>(items: T[], index: number, value: T) {
  const next = [...items]
  next[index] = value
  return next
}

export function ReadingPage({
  courseId,
  archive,
  historyUrl,
}: {
  courseId: number
  archive?: ArchivedReading
  historyUrl?: string
}) {
  const { t, i18n } = useTranslation()
  const course = useCurrentCourse()
  const targetCode = course?.target_language.code
  const { courseSlug } = useParams()
  const studyUrl = `/languages/${courseSlug}/study`
  const archiveUrl = historyUrl ?? `${studyUrl}/reading/history`
  const qc = useQueryClient()
  const [entry, setEntry] = useState<'generate' | 'own'>('generate')
  const [own, setOwn] = useState('')
  const [ownTitle, setOwnTitle] = useState('')
  const [savedOwnDraft, setSavedOwnDraft] = useState({ text: '', title: '' })
  const [scenario, setScenario] = useState('')
  const [savedScenario, setSavedScenario] = useState('')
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
  const [openedReading, setOpenedReading] = useState<ArchivedReading | null>(null)
  const material = archive ?? openedReading
  const questions = material?.questions ?? []
  const savedRun = material?.run_id
  const [answers, setAnswers] = useState<(number | null)[]>(archive?.selections ?? [])
  const [liveResults, setLiveResults] = useState<(ReadingResult | null)[]>([])
  const results = archive?.results ?? liveResults
  const [showQuestions, setShowQuestions] = useState(false)
  const [preparation, setPreparation] = useState<ReadingPreparation | null>(null)
  const [checks, setChecks] = useState<QuestionChecks>({})
  const [evidence, setEvidence] = useState<{ index: number; quote: string } | null>(null)
  const [error, setError] = useState('')
  const [returnPending, setReturnPending] = useState(false)
  const runId = useRef(crypto.randomUUID())
  const message = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.code === 'reading_length_unmet')
        return t('reading.lengthFailed')
      if (e instanceof ApiError && e.code === 'reading_too_short') return t('reading.tooShort')
      if (
        e instanceof ApiError &&
        e.code &&
        t(`studio.errors.${e.code}`) !== `studio.errors.${e.code}`
      )
        return t(`studio.errors.${e.code}`)
      return t('studio.error')
    },
    [t],
  )

  const collection = usePassageCollection(courseId, material?.passage, targetCode, message)
  const { passageRef, count, saving, saveError, setSaveError, reset } = collection
  const hasDraft =
    !material &&
    ((own.trim() ? own : '') !== savedOwnDraft.text ||
      ownTitle.trim() !== savedOwnDraft.title ||
      scenario.trim() !== savedScenario)
  const shouldWarn = count > 0 || hasDraft
  const blocker = useBlocker(shouldWarn)
  const invalidateReadingRequests = useCallback(() => {
    runId.current = crypto.randomUUID()
  }, [])
  useEffect(() => invalidateReadingRequests, [courseId, invalidateReadingRequests])

  function returnToSetup() {
    invalidateReadingRequests()
    setOpenedReading(null)
    setPreparation(null)
    setError('')
    setAnswers([])
    setLiveResults([])
    setChecks({})
    setShowQuestions(false)
    setEvidence(null)
    reset()
    setReturnPending(false)
    window.scrollTo({ top: 0 })
  }
  useEffect(() => {
    if (!shouldWarn) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [shouldWarn])

  async function start(pending: ReadingPreparation = {}) {
    const requestRun = runId.current
    setPreparation(pending)
    setError('')
    let text = pending.text
    let questionToken = pending.questionToken
    try {
      if (!text) {
        text =
          entry === 'own'
            ? { title: ownTitle.trim(), passage: own }
            : await readingApi.passage(courseId, {
                level,
                length,
                theme,
                format,
                source,
                topic: customTopic ? scenario : '',
                word_selection: wordMode,
                topic_selection: topicMode,
                word_ids: wordIds,
                topic_ids: topicIds,
              })
        if (runId.current !== requestRun) return
        if (text.passage.trim().split(/\s+/u).length < 30) {
          setPreparation(null)
          setError(t('reading.tooShort'))
          return
        }
        setPreparation({ text })
      }
      if (!questionToken) {
        const response = await readingApi.questions(courseId, text.passage)
        if (runId.current !== requestRun) return
        questionToken = response.token
        setPreparation({ text, questionToken })
      }
      const saved = await readingApi.archive(courseId, requestRun, {
        ...text,
        source: entry,
        question_token: questionToken,
      })
      if (saved.run_id !== requestRun)
        throw new Error('Reading archive response did not match the request')
      qc.setQueryData(['reading-archive', courseId, saved.run_id], saved)
      void qc.invalidateQueries({ queryKey: ['reading-history', courseId] })
      if (runId.current !== requestRun) return
      setOpenedReading(saved)
      setPreparation(null)
      setAnswers(saved.selections)
      setLiveResults(saved.results)
      if (entry === 'own') setSavedOwnDraft({ text: own, title: ownTitle.trim() })
      else if (customTopic) setSavedScenario(scenario.trim())
      window.scrollTo({ top: 0, behavior: scrollBehavior() })
    } catch (e) {
      if (runId.current !== requestRun) return
      if (questionToken && e instanceof ApiError && e.code === 'invalid_selection')
        setPreparation({ text })
      setError(questionToken ? t('reading.history.saveError') : message(e))
    }
  }

  async function checkAnswer(index: number) {
    const option = answers[index]
    if (!savedRun || option == null || checks[index]?.pending || results[index]) return
    const requestRun = runId.current
    setChecks((current) => ({ ...current, [index]: { pending: true } }))
    try {
      const { result } = await readingApi.answer(courseId, savedRun, index, option)
      const archiveKey = ['reading-archive', courseId, savedRun]
      await qc.cancelQueries({ queryKey: archiveKey })
      qc.setQueryData<ArchivedReading>(
        archiveKey,
        (current) =>
          current && {
            ...current,
            results: putAt(current.results, index, result),
            selections: putAt(current.selections, index, result.selected),
          },
      )
      void qc.invalidateQueries({ queryKey: ['reading-history', courseId] })
      void qc.invalidateQueries({ queryKey: ['languages', courseId] })
      if (runId.current !== requestRun) return
      if (!archive) setLiveResults((current) => putAt(current, index, result))
      setAnswers((current) => putAt(current, index, result.selected))
      setChecks((current) => ({ ...current, [index]: { pending: false } }))
    } catch (e) {
      if (runId.current === requestRun)
        setChecks((current) => ({ ...current, [index]: { pending: false, error: message(e) } }))
    }
  }

  function leaveReading() {
    if (returnPending) returnToSetup()
    else if (blocker.state === 'blocked') blocker.proceed()
  }

  function showEvidence(index: number, quote: string) {
    setEvidence({ index, quote })
    requestAnimationFrame(() => {
      const marked = passageRef.current?.querySelector('mark')
      marked?.focus({ preventScroll: true })
      marked?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
    })
  }

  function returnToQuestion(index: number) {
    const answer = document.getElementById(`reading-questions-feedback-${index}`)
    setEvidence(null)
    answer?.focus({ preventScroll: true })
    answer?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
  }

  const invalidNotebook =
    entry === 'generate' &&
    source === 'notebook' &&
    ((wordMode === 'none' && topicMode === 'none') ||
      (wordMode === 'manual' && !wordIds.length) ||
      (topicMode === 'manual' && !topicIds.length))
  const wordCount = material?.passage.trim().split(/\s+/u).length ?? 0
  return (
    <div
      className={`reading-page${material ? ' reading-session-page' : ' study-preparation'}`}
      data-study-mode="reading"
    >
      {preparation ? (
        <BackControl className="study-back" onClick={returnToSetup}>
          {t('common.back')}
        </BackControl>
      ) : material && !archive ? (
        <BackControl
          className="study-back"
          onClick={() => {
            if (shouldWarn) {
              setSaveError('')
              setReturnPending(true)
            } else returnToSetup()
          }}
        >
          {t('common.back')}
        </BackControl>
      ) : (
        <StudyBackControl to={archive ? archiveUrl : studyUrl} />
      )}
      {preparation ? (
        <>
          <StudyPageHeading title={t('studio.modes.reading')} icon="reading" />
          <section className="reading-setup">
            {error ? (
              <>
                <p role="alert" className="reading-error">
                  {error}
                </p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void start(preparation)}
                >
                  {t('insights.retry')}
                </button>
              </>
            ) : (
              <p role="status" className="lexicon-loading">
                <span className="lexicon-spinner" aria-hidden="true" />
                {t(
                  preparation.questionToken
                    ? 'reading.savingHistory'
                    : preparation.text
                      ? 'reading.preparingQuestions'
                      : 'reading.preparing',
                )}
              </p>
            )}
          </section>
        </>
      ) : !material ? (
        <>
          <StudyPageHeading
            title={t('studio.modes.reading')}
            description={t('studio.directory.descriptions.reading')}
            icon="reading"
          >
            <Link className="btn-secondary spread-action" to={archiveUrl}>
              <NavigationIcon name="journal" />
              {t('reading.history.title')}
            </Link>
          </StudyPageHeading>
          <div className="study-picker-sheet reading-picker-sheet">
            <PassageSourceTabs
              mode="reading"
              value={entry}
              onChange={setEntry}
              controls="reading-setup"
            />
            <section className="reading-setup" id="reading-setup">
              <fieldset>
                {entry === 'own' ? (
                  <OwnPassageFields
                    title={ownTitle}
                    text={own}
                    label={t('reading.paste')}
                    onTitle={setOwnTitle}
                    onText={setOwn}
                  />
                ) : (
                  <>
                    <section className="reading-topic-choice" aria-label={t('reading.topic')}>
                      <div className="reading-topic-heading">
                        <span>{t('reading.topic')}</span>
                        <div
                          className="reading-topic-modes"
                          role="group"
                          aria-label={t('reading.topic')}
                        >
                          <button
                            type="button"
                            aria-pressed={!customTopic}
                            className={!customTopic ? 'is-active' : ''}
                            onClick={() => setCustomTopic(false)}
                          >
                            {t('reading.topicAutomatic')}
                          </button>
                          <button
                            type="button"
                            aria-pressed={customTopic}
                            aria-controls="reading-custom-topic"
                            className={customTopic ? 'is-active' : ''}
                            onClick={() => setCustomTopic(true)}
                          >
                            {t('reading.topicCustom')}
                          </button>
                        </div>
                      </div>
                      {customTopic && (
                        <input
                          id="reading-custom-topic"
                          className="reading-topic-input"
                          aria-label={t('reading.topic')}
                          value={scenario}
                          maxLength={500}
                          onChange={(e) => setScenario(e.target.value)}
                          placeholder={t('reading.topicPlaceholder')}
                        />
                      )}
                    </section>
                    <PassageSettings
                      level={{ value: level, onChange: setLevel }}
                      theme={{ value: theme, onChange: setTheme }}
                      format={{ value: format, onChange: setFormat }}
                    />
                    <div className="reading-field">
                      <span>{t('reading.length')}</span>
                      <div
                        className="reading-lengths"
                        role="group"
                        aria-label={t('reading.length')}
                      >
                        {lengths.map((x) => (
                          <button
                            key={x}
                            className={length === x ? 'is-active' : ''}
                            aria-pressed={length === x}
                            onClick={() => setLength(x)}
                          >
                            {t(`reading.options.${x}`)}
                            <small>{t(`reading.ranges.${x}`)}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                    <ReadingNotebookSources
                      courseId={courseId}
                      source={source}
                      setSource={setSource}
                      wordMode={wordMode}
                      setWordMode={setWordMode}
                      topicMode={topicMode}
                      setTopicMode={setTopicMode}
                      wordIds={wordIds}
                      setWordIds={setWordIds}
                      topicIds={topicIds}
                      setTopicIds={setTopicIds}
                    />
                  </>
                )}
              </fieldset>
              {error && (
                <p role="alert" className="reading-error">
                  {error}
                </p>
              )}
              <footer className="reading-setup-footer">
                <button
                  className="btn-primary spread-action"
                  disabled={invalidNotebook || (entry === 'own' && !own.trim())}
                  onClick={() => void start()}
                >
                  {t('reading.start')}
                  <NavigationIcon name="forward" />
                </button>
              </footer>
            </section>
          </div>
        </>
      ) : (
        <>
          <div className="reading-toolbar">
            {archive && (
              <time dateTime={archive.finished_at}>
                {new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' }).format(
                  new Date(archive.finished_at),
                )}
              </time>
            )}
            {collection.button}
          </div>
          <article className="reading-paper reading-session">
            <header className="reading-session-title">
              <span className="study-page-icon">
                <NavigationIcon name="reading" />
              </span>
              <h1
                className="session-title"
                lang={material.level ? targetCode : undefined}
                dir="auto"
              >
                {material.title}
              </h1>
              {material.level && (
                <span
                  className="reading-paper-level session-status notebook-entry-chip"
                  aria-label={`${t('reading.level')} ${material.level}`}
                >
                  {material.level}
                </span>
              )}
            </header>
            <div
              className="reading-passage"
              lang={targetCode}
              dir="auto"
              ref={passageRef}
              tabIndex={0}
            >
              {renderStudyPassage(material.passage, evidence?.quote)}
            </div>
            {evidence && (
              <button
                type="button"
                className="btn-secondary reading-evidence-return"
                onClick={() => returnToQuestion(evidence.index)}
              >
                <NavigationIcon name="down" />
                {t('reading.backToQuestion')}
              </button>
            )}
            <footer>{t('reading.wordCount', { count: wordCount })}</footer>
          </article>
          {questions.length > 0 && (
            <StudyDisclosure
              id="reading-question-panel"
              open={showQuestions}
              label={t(showQuestions ? 'reading.hideQuestions' : 'reading.showQuestions')}
              onToggle={() => {
                setShowQuestions(!showQuestions)
                setEvidence(null)
              }}
            >
              <StudyQuestions
                id="reading-questions"
                questions={questions}
                results={results}
                answers={answers}
                checks={checks}
                targetCode={targetCode}
                disabled={!savedRun}
                onChoose={(index, option) => setAnswers((v) => putAt(v, index, option))}
                checkAnswer={checkAnswer}
                showEvidence={showEvidence}
              />
            </StudyDisclosure>
          )}
        </>
      )}
      {collection.controls}
      {(blocker.state === 'blocked' || returnPending) && (
        <Modal
          title={t(count ? 'reading.unsavedTitle' : 'reliability.discardDraft')}
          onClose={() => {
            if (!saving) {
              setReturnPending(false)
              blocker.reset?.()
            }
          }}
          className="reading-dialog"
        >
          <p>
            {count
              ? t('reading.unsavedHint', { count: count })
              : t(material ? 'reliability.leaveHint' : 'reliability.unsaved')}
          </p>
          {saveError && (
            <p role="alert" className="reading-error">
              {saveError}
            </p>
          )}
          <div className="reading-exit-actions">
            {count > 0 && (
              <button
                className="btn-ghost"
                disabled={saving}
                onClick={() => {
                  setReturnPending(false)
                  blocker.reset?.()
                }}
              >
                {t('reading.return')}
              </button>
            )}
            <button className="btn-secondary" disabled={saving} onClick={leaveReading}>
              {t('reading.discardExit')}
            </button>
            {count > 0 ? (
              <button
                className="btn-primary"
                disabled={saving}
                onClick={() => void collection.save(leaveReading)}
              >
                {t('reading.saveNotebook')}
              </button>
            ) : (
              <button
                className="btn-primary"
                disabled={saving}
                onClick={() => {
                  setReturnPending(false)
                  blocker.reset?.()
                }}
              >
                {t('reading.return')}
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
