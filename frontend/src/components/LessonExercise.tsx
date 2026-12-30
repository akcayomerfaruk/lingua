import { Fragment, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Lesson, LessonQuestion } from '../api/learningPath'
import type { LessonAct } from './NotebookLesson'
import { SpeakButton } from './SpeakButton'
import { LessonStrip } from './LessonStrip'
import { LessonSuggestions } from './LessonSuggestions'
import type { Collection } from '../hooks/useCollection'
import { useLessonDraft } from '../hooks/useLessonDraft'
import { langNameWithin } from '../lib/langName'
import { focusStudy } from '../lib/studyFocus'
import { NavigationIcon } from './NavigationIcon'

type Judgement = NonNullable<LessonQuestion['result']>['judgement']

function JudgementDetails({ judgement, langCode }: { judgement: Judgement; langCode: string }) {
  const { t } = useTranslation()
  return (
    <>
      {judgement.explanation && <p className="study-result-explanation">{judgement.explanation}</p>}
      {!!judgement.issues?.length && (
        <ul className="lesson-feedback-issues">
          {judgement.issues.map((issue, index) => (
            <li key={index}>
              <strong>{t(`lessonNotebook.issue.${issue.kind}`)}</strong>
              {(issue.original || issue.replacement) && (
                <div className="lesson-correction" lang={langCode} dir="auto">
                  {issue.original && <del>{issue.original}</del>}
                  {issue.original && issue.replacement && <span aria-hidden="true">→</span>}
                  {issue.replacement && <ins>{issue.replacement}</ins>}
                </div>
              )}
              <p>{issue.explanation}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function LessonExercise({
  courseId,
  lesson,
  langCode,
  busyAction,
  act,
  hint,
  collection,
  notice,
  limited,
  onEdit,
  onLeave,
}: {
  courseId: number
  lesson: Lesson
  langCode: string
  busyAction: string | null
  act: LessonAct
  /** Only where the left page is out of sight. */
  hint?: ReactNode
  collection: Collection
  /** Why the last action failed. */
  notice?: ReactNode
  /** The daily limit stopped the last action; the lesson goes on another day. */
  limited: boolean
  onEdit: () => void
  onLeave: () => void
}) {
  const { t, i18n } = useTranslation()
  const { exercise, stage, progress } = lesson
  const { draft, setDraft: changeDraft, placedWord } = useLessonDraft(lesson)
  const { answer, order } = draft
  const setDraft: typeof changeDraft = (change) => {
    onEdit()
    changeDraft(change)
  }
  const result = exercise?.result
  const judgement = result?.judgement
  const arranging = stage === 'arrange'
  const resultRef = useRef<HTMLElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const checkButton = useRef<HTMLButtonElement>(null)
  const bank = useRef(new Map<number, HTMLButtonElement>())
  const selected = useRef(new Map<number, HTMLButtonElement>())
  const pendingFocus = useRef<(() => void) | null>(null)
  const busy = !!busyAction
  const canEdit = !busyAction || busyAction === 'hint'
  const stageComplete = (arranging ? progress.arranged : progress.written) >= 5
  // The studied word or structure is right and only something small beside it is not.
  const focusRight = judgement?.verdict === 'focus_correct'
  const correct =
    judgement?.verdict === 'correct' || judgement?.verdict === 'valid_alternative' || focusRight
  const hasNote = correct && !!judgement?.issues?.length
  useEffect(() => {
    if (result || exercise?.revealed) focusStudy(resultRef.current)
  }, [result, exercise?.revealed])
  useLayoutEffect(() => {
    if (input.current) {
      input.current.style.height = 'auto'
      input.current.style.height = `${input.current.scrollHeight}px`
    }
  }, [answer])
  useLayoutEffect(() => {
    pendingFocus.current?.()
    pendingFocus.current = null
  }, [order])
  if (!exercise) return null
  // Only as long as the words before them stay where they were.
  const standsRight = (position: number) =>
    !!exercise.retry &&
    position < exercise.retry.right.length &&
    order.slice(0, position + 1).every((index, i) => index === exercise.retry!.right[i])
  function add(index: number, keyboard: boolean) {
    if (keyboard)
      pendingFocus.current = () => {
        const next = exercise!.tokens.findIndex((_, i) => i !== index && !order.includes(i))
        const target = next >= 0 ? bank.current.get(next) : checkButton.current
        target?.focus({ preventScroll: true })
      }
    setDraft((current) => ({
      ...current,
      order: current.order.includes(index) ? current.order : [...current.order, index],
    }))
  }
  function remove(index: number, position: number) {
    const remaining = order.filter((i) => i !== index)
    pendingFocus.current = () =>
      (
        selected.current.get(remaining[Math.min(position, remaining.length - 1)]) ??
        bank.current.get(index)
      )?.focus({ preventScroll: true })
    setDraft((current) => ({ ...current, order: current.order.filter((i) => i !== index) }))
  }
  const resultTitle = t(
    focusRight
      ? lesson.kind === 'topic'
        ? 'studyFlow.topicRight'
        : 'studyFlow.wordRight'
      : correct
        ? hasNote
          ? 'lessonNotebook.acceptedNote'
          : 'studyFlow.correctTitle'
        : 'studyFlow.incorrectTitle',
  )
  // Right words need no second version; a mistake or a slip is shown beside its correction.
  const reference = correct && !focusRight ? judgement?.corrected : result?.expected
  const continueLabel = !correct
    ? 'studyFlow.newQuestion'
    : stageComplete
      ? arranging
        ? 'studyFlow.nextStage'
        : 'studyFlow.finishStage'
      : 'studyFlow.continue'
  const pauseButton = (
    <button type="button" className="btn-primary" onClick={onLeave}>
      {t('lessonNotebook.takeBreak')}
    </button>
  )
  return (
    <>
      {result ? (
        <>
          <section
            ref={resultRef}
            tabIndex={-1}
            aria-label={resultTitle}
            className={`study-result ${correct ? 'is-correct' : 'is-incorrect'}`}
          >
            <div className="study-result-heading" role="status">
              {correct && (
                <svg
                  className="study-success-mark"
                  viewBox="0 0 48 48"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="24" cy="24" r="22" />
                  <path d="m14 24 7 7 13-14" />
                </svg>
              )}
              <div>
                <h2>{resultTitle}</h2>
                {correct && (
                  <p>{t(focusRight ? 'studyFlow.focusRightHint' : 'studyFlow.correctHint')}</p>
                )}
              </div>
            </div>
            <span className="study-builder-heading">
              {t(!correct && arranging ? 'studyFlow.yourAttempt' : 'studyFlow.yourSentence')}
            </span>
            {correct && arranging ? (
              <div
                data-lesson-sentence
                className="study-result-words"
                lang={langCode}
                aria-label={result.answer}
              >
                {result.answer.split(' ').map((word, index) => (
                  <Fragment key={index}>
                    {index > 0 && ' '}
                    <span style={{ animationDelay: `${Math.min(index * 35, 250)}ms` }}>{word}</span>
                  </Fragment>
                ))}
              </div>
            ) : (
              <p data-lesson-sentence className="study-result-sentence" lang={langCode} dir="auto">
                {result.answer}
              </p>
            )}
            <JudgementDetails judgement={result.judgement} langCode={langCode} />
            {reference ? (
              <div className="study-result-reference">
                <span className="study-builder-heading">
                  {t(
                    correct && !focusRight
                      ? 'lessonNotebook.polishedAnswer'
                      : 'lessonNotebook.naturalAnswer',
                  )}
                </span>
                <p
                  data-lesson-sentence
                  className="study-result-sentence"
                  lang={langCode}
                  dir="auto"
                >
                  {reference}
                </p>
                <SpeakButton text={reference} langCode={langCode} variant="lesson" />
              </div>
            ) : (
              correct && (
                <div className="lesson-result-audio">
                  <SpeakButton text={result.answer} langCode={langCode} variant="lesson" />
                </div>
              )
            )}
            {result.another && (
              <div className="study-result-reference is-another">
                <span className="study-builder-heading">{t('lessonNotebook.anotherWay')}</span>
                <p
                  data-lesson-sentence
                  className="study-result-sentence"
                  lang={langCode}
                  dir="auto"
                >
                  {result.another}
                </p>
                <SpeakButton text={result.another} langCode={langCode} variant="lesson" />
              </div>
            )}
            {!!result.judgement.suggestions?.length && (
              <LessonSuggestions
                courseId={courseId}
                collection={collection}
                suggestions={result.judgement.suggestions}
                sentence={result.expected}
                target={langCode}
                disabled={busy}
              />
            )}
          </section>
        </>
      ) : exercise.revealed ? (
        <section
          className="study-result is-revealed"
          ref={resultRef}
          tabIndex={-1}
          aria-label={t('studyFlow.answerRevealed')}
        >
          <span className="study-builder-heading">{t('studyFlow.answerRevealed')}</span>
          <p data-lesson-sentence className="study-result-sentence" lang={langCode} dir="auto">
            {exercise.revealed}
          </p>
          <SpeakButton text={exercise.revealed} langCode={langCode} variant="lesson" />
          <p className="studio-note">{t('studyFlow.revealHint')}</p>
        </section>
      ) : (
        <>
          <p className="studio-note lesson-instruction">
            {t(arranging ? 'studyFlow.arrangeHint' : 'studyFlow.writeHint')}
          </p>
          {arranging ? (
            <>
              <section className={`study-sentence-builder ${order.length ? 'has-words' : ''}`}>
                <div className="study-builder-heading">
                  <span>{t('studyFlow.yourSentence')}</span>
                  <span className="study-builder-count" aria-live="polite">
                    {order.length} / {exercise.tokens.length}
                  </span>
                </div>
                <div
                  className="study-tile-answer"
                  role="group"
                  aria-label={t('studyFlow.yourSentence')}
                  lang={langCode}
                >
                  {order.map((index, position) => (
                    <button
                      type="button"
                      ref={(node) => {
                        if (node) selected.current.set(index, node)
                        else selected.current.delete(index)
                      }}
                      className={`study-tile study-tile-selected ${standsRight(position) ? 'is-right' : ''} ${index === placedWord ? 'is-placed' : ''}`}
                      key={index}
                      disabled={!canEdit || stageComplete}
                      aria-label={t('studyFlow.removeWord', { word: exercise.tokens[index] })}
                      onClick={() => remove(index, position)}
                    >
                      <span className="study-tile-number" aria-hidden="true">
                        {position + 1}
                      </span>
                      <span>{exercise.tokens[index]}</span>
                      <span className="study-tile-remove" aria-hidden="true">
                        ×
                      </span>
                    </button>
                  ))}
                </div>
                <p className="sr-only" role="status">
                  {placedWord !== undefined &&
                    t('studyFlow.wordPlaced', { word: exercise.tokens[placedWord] })}
                </p>
              </section>
              <div className="study-word-bank">
                <span className="study-builder-heading">{t('studyFlow.wordBank')}</span>
                <div className="study-tiles" lang={langCode}>
                  {exercise.tokens.map((token, index) => (
                    <button
                      type="button"
                      ref={(node) => {
                        if (node) bank.current.set(index, node)
                        else bank.current.delete(index)
                      }}
                      className={`study-tile study-tile-available ${order.includes(index) ? 'is-used' : ''}`}
                      key={index}
                      disabled={!canEdit || stageComplete || order.includes(index)}
                      aria-label={t('studyFlow.addWord', { word: token })}
                      onClick={(event) => add(index, event.detail === 0)}
                    >
                      <span>{token}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <label className="study-writing">
              <span className="study-builder-heading">{t('studyFlow.yourSentence')}</span>
              <textarea
                ref={input}
                className="study-writing-input ruled"
                lang={langCode}
                name="sentence"
                placeholder={t('studyFlow.writePlaceholder')}
                value={answer}
                disabled={!canEdit || stageComplete}
                onChange={(event) => {
                  const value = event.target.value
                  setDraft((current) => ({ ...current, answer: value }))
                }}
                maxLength={1000}
                rows={2}
                autoComplete="off"
              />
            </label>
          )}
          {exercise.uncounted === 'unclear' && (
            <aside className="study-feedback" role="status">
              <strong>{t('path.verdicts.uncertain')}</strong>
              <p>{t('lessonNotebook.uncertainHint')}</p>
            </aside>
          )}
          {exercise.uncounted === 'other_language' && (
            <aside className="study-feedback" role="status">
              <strong>
                {t('studyFlow.writeInLanguage', {
                  language: langNameWithin(t, langCode, i18n.language),
                })}
              </strong>
              <p>{t('studyFlow.writeInLanguageHint')}</p>
            </aside>
          )}
          {exercise.retry && exercise.uncounted !== 'other_language' && (
            <aside className="study-feedback" role="status">
              <p>{exercise.retry.hint || t(`lessonNotebook.retryHint.${exercise.retry.kind}`)}</p>
              {exercise.retry.right.length > 0 && (
                <p className="study-right-words">{t('studyFlow.rightWords')}</p>
              )}
            </aside>
          )}
          {hint}
        </>
      )}
      {notice}
      <footer className="book-actions lesson-footer">
        {result || exercise.revealed ? (
          limited ? (
            pauseButton
          ) : busyAction === 'next' && !correct ? (
            <LessonStrip
              tone="writing"
              title={t('lessonNotebook.questionWriting')}
              text={t('lessonNotebook.questionWritingHint')}
            />
          ) : (
            <button
              className="btn-primary study-continue"
              disabled={busy}
              onClick={() => void act('next')}
            >
              {t(result ? continueLabel : 'studyFlow.newQuestion')}
              <NavigationIcon name="forward" />
            </button>
          )
        ) : (
          <>
            <button
              className="btn-secondary lesson-hint-button"
              disabled={busy || stageComplete || !exercise.hints_left}
              aria-busy={busyAction === 'hint'}
              onClick={() => void act('hint', arranging ? { order } : {})}
            >
              <NavigationIcon name="hint" />
              <span>{t('studyFlow.hint')}</span>
              {/* When writing, how many parts can be opened is known once they are there. */}
              {(arranging || exercise.hint) && (
                <span className="lesson-hints-left">
                  <span aria-hidden="true">{exercise.hints_left}</span>
                  <span className="sr-only">
                    {t('studyFlow.hintsLeft', { count: exercise.hints_left })}
                  </span>
                </span>
              )}
            </button>
            <button
              className="btn-ghost"
              disabled={busy || stageComplete}
              onClick={() => void act('reveal')}
            >
              {t(busyAction === 'reveal' ? 'lessonNotebook.revealPending' : 'studyFlow.reveal')}
            </button>
            {limited ? (
              pauseButton
            ) : (
              <button
                ref={checkButton}
                className="btn-primary"
                disabled={
                  busy ||
                  stageComplete ||
                  (arranging ? order.length !== exercise.tokens.length : !answer.trim())
                }
                onClick={() => void act('answer', arranging ? { order } : { answer })}
              >
                {t(
                  busyAction === 'answer'
                    ? 'lessonNotebook.checkPending'
                    : exercise.retry
                      ? 'lessonNotebook.tryAgain'
                      : 'lessonNotebook.check',
                )}
              </button>
            )}
          </>
        )}
      </footer>
    </>
  )
}
