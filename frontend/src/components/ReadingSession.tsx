import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { readingApi, readingQuery, type ArchivedReading } from '../api/reading'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLeaveBlocker } from '../hooks/useLeaveBlocker'
import { renderStudyPassage, usePassageCollection } from '../hooks/usePassageCollection'
import { useWideScreen } from '../hooks/useWideScreen'
import { readingErrorText } from '../lib/readingErrors'
import { scrollBehavior } from '../lib/scrollBehavior'
import { BackControl } from './BackControl'
import { NavigationIcon } from './NavigationIcon'
import { ReadingLeaveDialog } from './ReadingLeaveDialog'
import { StudyBackControl } from './StudyBackControl'
import { StudyQuestions, type QuestionChecks } from './StudyQuestions'
import '../reading.css'

/** The sentence that proves an answer, marked in the text for a while. */
type Evidence = { index: number; quote: string; faded: boolean }
const MARK_TIME = 10_000

function putAt<T>(items: T[], index: number, value: T) {
  const next = [...items]
  next[index] = value
  return next
}

/**
 * A saved text with its questions. The way back is the list it was opened from, or the form it was
 * just made with.
 */
export function ReadingSession({
  courseId,
  reading,
  ...back
}: { courseId: number; reading: ArchivedReading } & (
  { historyUrl: string } | { onBack: () => void }
)) {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const wide = useWideScreen()
  const targetCode = useCurrentCourse()?.target_language.code
  const fromHistory = 'historyUrl' in back
  const [answers, setAnswers] = useState<(number | null)[]>(reading.selections)
  const [checks, setChecks] = useState<QuestionChecks>({})
  const [evidence, setEvidence] = useState<Evidence | null>(null)
  const [returnPending, setReturnPending] = useState(false)
  const collection = usePassageCollection(courseId, reading.passage, targetCode, (error) =>
    readingErrorText(t, error),
  )
  const { passageRef, count, saving, saveError, setSaveError } = collection
  const blocker = useLeaveBlocker(count > 0)
  const wordCount = reading.passage.trim().split(/\s+/u).length

  async function checkAnswer(index: number) {
    const option = answers[index]
    if (option == null || checks[index]?.pending || reading.results[index]) return
    setChecks((current) => ({ ...current, [index]: { pending: true } }))
    try {
      const { result } = await readingApi.answer(courseId, reading.run_id, index, option)
      const key = readingQuery(courseId, reading.run_id).queryKey
      await qc.cancelQueries({ queryKey: key })
      qc.setQueryData(
        key,
        (current) =>
          current && {
            ...current,
            results: putAt(current.results, index, result),
            selections: putAt(current.selections, index, result.selected),
          },
      )
      void qc.invalidateQueries({ queryKey: ['reading-history', courseId] })
      void qc.invalidateQueries({ queryKey: ['languages', courseId] })
      setAnswers((current) => putAt(current, index, result.selected))
      setChecks((current) => ({ ...current, [index]: { pending: false } }))
    } catch (e) {
      setChecks((current) => ({
        ...current,
        [index]: { pending: false, error: readingErrorText(t, e) },
      }))
    }
  }

  function leave() {
    if (returnPending && !fromHistory) back.onBack()
    else if (blocker.state === 'blocked') blocker.proceed()
  }

  // Every press sets a new object, so the time starts again.
  useEffect(() => {
    if (!evidence || evidence.faded) return
    const timer = setTimeout(() => setEvidence({ ...evidence, faded: true }), MARK_TIME)
    return () => clearTimeout(timer)
  }, [evidence])

  function showEvidence(index: number, quote: string) {
    setEvidence({ index, quote, faded: false })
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

  return (
    <div className="reading-page reading-session-page" data-study-mode="reading">
      {fromHistory ? (
        <StudyBackControl to={back.historyUrl} />
      ) : (
        <BackControl
          className="study-back"
          onClick={() => {
            if (count > 0) {
              setSaveError('')
              setReturnPending(true)
            } else back.onBack()
          }}
        >
          {t('common.back')}
        </BackControl>
      )}
      <div className="open-book is-even reading-book">
        <article className="book-side is-plain">
          <div className="book-follow">
            <header className="reading-session-title">
              <p className="book-kicker">
                {reading.level && (
                  <span
                    className="reading-paper-level session-status notebook-entry-chip"
                    aria-label={`${t('reading.level')} ${reading.level}`}
                  >
                    {reading.level}
                  </span>
                )}
                <span>{t('reading.wordCount', { count: wordCount })}</span>
                {fromHistory && (
                  <time dateTime={reading.finished_at}>
                    {new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                      dateStyle: 'medium',
                    }).format(new Date(reading.finished_at))}
                  </time>
                )}
              </p>
              <h1
                className="session-title"
                lang={reading.level ? targetCode : undefined}
                dir="auto"
              >
                {reading.title}
              </h1>
            </header>
            <div
              className={`reading-passage ${evidence?.faded ? 'is-mark-faded' : ''}`}
              lang={targetCode}
              dir="auto"
              ref={passageRef}
              tabIndex={0}
            >
              {renderStudyPassage(reading.passage, evidence?.quote)}
            </div>
            {!wide && evidence && !evidence.faded && (
              <button
                type="button"
                className="btn-secondary reading-evidence-return"
                onClick={() => returnToQuestion(evidence.index)}
              >
                <NavigationIcon name="down" />
                {t('reading.backToQuestion')}
              </button>
            )}
          </div>
        </article>
        <section className="book-page">
          <div className="book-follow">
            <div className="book-heading">
              <h2>{t('reading.questions')}</h2>
              {collection.button}
            </div>
            <StudyQuestions
              id="reading-questions"
              questions={reading.questions}
              results={reading.results}
              answers={answers}
              checks={checks}
              targetCode={targetCode}
              onChoose={(index, option) => setAnswers((v) => putAt(v, index, option))}
              checkAnswer={checkAnswer}
              showEvidence={showEvidence}
            />
          </div>
        </section>
      </div>
      {collection.controls}
      {(blocker.state === 'blocked' || returnPending) && (
        <ReadingLeaveDialog
          count={count}
          saving={saving}
          error={saveError}
          onStay={() => {
            setReturnPending(false)
            blocker.reset?.()
          }}
          onLeave={leave}
          onSave={() => void collection.save(leave)}
        />
      )}
    </div>
  )
}
