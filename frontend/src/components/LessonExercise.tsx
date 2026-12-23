import { Fragment, useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { ContextLesson, LessonFeedback } from '../api/learningPath'
import type { LessonAct } from './NotebookLesson'
import { SpeakButton } from './SpeakButton'
import { useConfirm } from '../hooks/useConfirm'
import { useLessonDraft } from '../hooks/useLessonDraft'
import { focusStudy } from '../lib/studyFocus'
import { NavigationIcon } from './NavigationIcon'

function FeedbackDetails({
  feedback,
  langCode,
}: {
  feedback: LessonFeedback | null
  langCode: string
}) {
  const { t } = useTranslation()
  if (!feedback) return null
  return (
    <>
      {feedback.explanation && <p className="study-result-explanation">{feedback.explanation}</p>}
      {!!feedback.issues?.length && (
        <ul className="lesson-feedback-issues">
          {feedback.issues.map((issue, index) => (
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
  lesson,
  langCode,
  busyAction,
  act,
}: {
  lesson: ContextLesson
  langCode: string
  busyAction: string | null
  act: LessonAct
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const { draft, setDraft } = useLessonDraft()
  const { answer, order } = draft
  const { exercise, stage, feedback } = lesson
  const result = exercise?.result
  const resultRef = useRef<HTMLElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const checkButton = useRef<HTMLButtonElement>(null)
  const bank = useRef(new Map<number, HTMLButtonElement>())
  const selected = useRef(new Map<number, HTMLButtonElement>())
  const pendingFocus = useRef<(() => void) | null>(null)
  const busy = !!busyAction
  const canEdit = !busyAction || busyAction === 'help'
  const stageComplete = (lesson.progress?.[stage - 1] ?? 0) >= 5
  const correct = result?.verdict === 'correct' || result?.verdict === 'valid_alternative'
  const hasNote = correct && !!feedback?.issues?.length
  useEffect(() => {
    if (result || exercise?.revealed) focusStudy(resultRef.current)
  }, [result, exercise?.revealed])
  useLayoutEffect(() => {
    if (input.current) {
      input.current.style.height = 'auto'
      input.current.style.height = `${Math.max(64, Math.min(240, input.current.scrollHeight))}px`
    }
  }, [answer])
  useLayoutEffect(() => {
    pendingFocus.current?.()
    pendingFocus.current = null
  }, [order])
  if (!exercise) return null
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
  async function restart() {
    if (
      await confirm({
        title: t('reliability.restart'),
        message: t('reliability.restartConfirm'),
        danger: true,
      })
    )
      await act('restart')
  }
  const continueLabel = !correct
    ? 'studyFlow.newQuestion'
    : stageComplete
      ? stage === 1
        ? 'studyFlow.nextStage'
        : 'studyFlow.finishStage'
      : 'studyFlow.continue'
  return (
    <>
      <section
        data-study-prompt
        className="study-translation"
        tabIndex={-1}
        aria-label={t('studyFlow.translatePrompt')}
      >
        <span className="study-builder-heading">{t('studyFlow.translatePrompt')}</span>
        <p data-study-source className="study-exercise-prompt">
          {exercise.translation}
        </p>
      </section>
      {result ? (
        <>
          <section
            ref={resultRef}
            tabIndex={-1}
            aria-label={t(
              correct
                ? hasNote
                  ? 'lessonNotebook.acceptedNote'
                  : 'studyFlow.correctTitle'
                : 'studyFlow.incorrectTitle',
            )}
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
                <h2>
                  {t(
                    correct
                      ? hasNote
                        ? 'lessonNotebook.acceptedNote'
                        : 'studyFlow.correctTitle'
                      : 'studyFlow.incorrectTitle',
                  )}
                </h2>
                {correct && <p>{t('studyFlow.correctHint')}</p>}
              </div>
            </div>
            <span className="study-builder-heading">
              {t(!correct && stage === 1 ? 'studyFlow.yourAttempt' : 'studyFlow.yourSentence')}
            </span>
            {correct && stage === 1 ? (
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
            <FeedbackDetails feedback={feedback} langCode={langCode} />
            {(!correct && feedback?.expected) || (correct && feedback?.corrected) ? (
              <div className="study-result-reference">
                <span className="study-builder-heading">
                  {t(correct ? 'lessonNotebook.polishedAnswer' : 'lessonNotebook.naturalAnswer')}
                </span>
                <p
                  data-lesson-sentence
                  className="study-result-sentence"
                  lang={langCode}
                  dir="auto"
                >
                  {correct ? feedback?.corrected : feedback?.expected}
                </p>
                <SpeakButton
                  text={(correct ? feedback?.corrected : feedback?.expected) ?? ''}
                  langCode={langCode}
                  variant="lesson"
                />
              </div>
            ) : (
              correct && (
                <div className="lesson-result-audio">
                  <SpeakButton text={result.answer} langCode={langCode} variant="lesson" />
                </div>
              )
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
            {t(stage === 1 ? 'studyFlow.arrangeHint' : 'studyFlow.writeHint')}
          </p>
          {stage === 1 ? (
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
                      className="study-tile study-tile-selected"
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
            <label className={`study-writing ${answer.trim() ? 'has-answer' : ''}`}>
              <span className="study-builder-heading">{t('studyFlow.yourSentence')}</span>
              <textarea
                ref={input}
                className="study-writing-input"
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
          {feedback?.verdict === 'uncertain' && (
            <aside className="study-feedback" role="status">
              <strong>{t('path.verdicts.uncertain')}</strong>
              <p>{feedback.explanation || t('lessonNotebook.uncertainHint')}</p>
            </aside>
          )}
          {lesson.retry && (
            <aside className="study-feedback" role="status">
              <p>{lesson.retry.hint || t(`lessonNotebook.retryHint.${lesson.retry.kind}`)}</p>
            </aside>
          )}
          {exercise.hint && (
            <aside className="study-hint" role="status">
              <h2>{t('studyFlow.structureHint')}</h2>
              <p>{exercise.hint}</p>
              {!!exercise.hint_steps?.length && (
                <ol>
                  {exercise.hint_steps.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
              )}
              {exercise.hint_note && <p className="lesson-quiet-note">{exercise.hint_note}</p>}
            </aside>
          )}
        </>
      )}
      <footer className={`lesson-footer ${!result && !exercise.revealed ? 'is-answering' : ''}`}>
        {result ? (
          <button
            className="btn-primary study-continue"
            disabled={busy}
            onClick={() => void act('next')}
          >
            {t(busyAction === 'next' ? 'lessonNotebook.nextPending' : continueLabel)}
            <NavigationIcon name="forward" />
          </button>
        ) : exercise.revealed ? (
          <button
            className="btn-primary study-continue"
            disabled={busy}
            onClick={() => void act('replace')}
          >
            {t(busyAction === 'replace' ? 'lessonNotebook.nextPending' : 'studyFlow.newQuestion')}
            <NavigationIcon name="forward" />
          </button>
        ) : (
          <div className="path-actions lesson-answer-actions">
            <button
              ref={checkButton}
              className="btn-primary"
              disabled={
                busy ||
                stageComplete ||
                (stage === 1 ? order.length !== exercise.tokens.length : !answer.trim())
              }
              onClick={() => void act('answer', answer, order)}
            >
              {t(
                busyAction === 'answer'
                  ? 'lessonNotebook.checkPending'
                  : lesson.retry
                    ? 'lessonNotebook.tryAgain'
                    : 'lessonNotebook.check',
              )}
            </button>
            <button
              className="btn-secondary"
              disabled={busy || stageComplete || !!exercise.hint}
              onClick={() => void act('help')}
            >
              {t(busyAction === 'help' ? 'lessonNotebook.hintPending' : 'studyFlow.hint')}
            </button>
            <button
              className="btn-ghost"
              disabled={busy || stageComplete}
              onClick={() => void act('reveal')}
            >
              {t(busyAction === 'reveal' ? 'lessonNotebook.revealPending' : 'studyFlow.reveal')}
            </button>
          </div>
        )}
        {!lesson.completed && (
          <button
            type="button"
            className="lesson-restart"
            disabled={busy}
            onClick={() => void restart()}
          >
            <NavigationIcon name="repeat" />
            {t('reliability.restart')}
          </button>
        )}
      </footer>
    </>
  )
}
