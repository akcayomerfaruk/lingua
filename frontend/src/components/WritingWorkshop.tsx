import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Feedback, PracticeSession } from '../api/practice'
import '../writing.css'
import { ReviewChange, ReviewHighlights, ReviewMore } from './ReviewNotes'

function RequirementRows({ feedback, target }: { feedback: Feedback; target?: string }) {
  const { t } = useTranslation()
  return (
    <div className="writing-review-requirements">
      {feedback.requirements?.map((row) => (
        <div className="writing-requirement" key={row.requirement ?? 'length'}>
          <h3>
            {row.requirement ??
              (row.measurement && t('writingReview.lengthRange', row.measurement))}
          </h3>
          <p>
            <strong>{t(`writingReview.${row.status}`)}</strong> ·{' '}
            {row.measurement
              ? t('writingReview.lengthResult', row.measurement)
              : row.verification_uncertain
                ? t('writingReview.evidenceUncertain')
                : row.explanation}
          </p>
          {row.evidence && (
            <blockquote lang={target} dir="auto">
              {row.evidence}
            </blockquote>
          )}
        </div>
      ))}
    </div>
  )
}

/** The left page: the task, and after a review the corrections, in sight while the text is edited. */
export function WritingTask({
  session,
  busy,
  stale,
  target,
  onGenerate,
}: {
  session: PracticeSession
  busy: boolean
  stale: boolean
  target?: string
  onGenerate: () => void
}) {
  const { t } = useTranslation()
  const { assignment, feedback } = session.state
  const [taskOpen, setTaskOpen] = useState(() => window.matchMedia('(width >= 60rem)').matches)
  return (
    <div className="writing-task">
      {assignment ? (
        <details open={taskOpen} onToggle={(event) => setTaskOpen(event.currentTarget.open)}>
          <summary>{t('writingReview.task')}</summary>
          <p className="writing-task-prompt">{assignment.prompt}</p>
          {!!assignment.requirements?.length && (
            <div className="writing-requirements">
              <h3>{t('writingReview.expectations')}</h3>
              <ul>
                {assignment.requirements.map((row) => (
                  <li key={row}>{row}</li>
                ))}
                {!assignment.length_requirement && assignment.min_words != null && (
                  <li>
                    {t('writingReview.lengthRange', {
                      min: assignment.min_words,
                      max: assignment.max_words,
                    })}
                  </li>
                )}
              </ul>
            </div>
          )}
          {(assignment.audience || assignment.purpose) && (
            <dl>
              {assignment.audience && (
                <>
                  <dt>{t('writingReview.audience')}</dt>
                  <dd>{assignment.audience}</dd>
                </>
              )}
              {assignment.purpose && (
                <>
                  <dt>{t('writingReview.purpose')}</dt>
                  <dd>{assignment.purpose}</dd>
                </>
              )}
            </dl>
          )}
          {!!assignment.guiding_questions?.length && (
            <details>
              <summary>{t('writingReview.guidingQuestions')}</summary>
              <ul>
                {assignment.guiding_questions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </details>
          )}
        </details>
      ) : (
        <>
          <h2>{t('writingReview.freeWriting')}</h2>
          <p>{t('writingReview.freeHint')}</p>
          {session.status === 'active' && (
            <button className="btn-secondary" disabled={busy} onClick={onGenerate}>
              {t('journey.writingPrompt')}
            </button>
          )}
        </>
      )}
      {feedback && (stale || !!feedback.corrections?.length) && (
        <section className="writing-fixes">
          <h2>{t('writingReview.nextEdits')}</h2>
          {stale && (
            <p role="status" className="review-stale">
              {t('writingReview.stale')}
            </p>
          )}
          {feedback.corrections?.map((correction, index) => (
            <ReviewChange
              key={index}
              quote={correction.quote}
              suggestion={correction.suggestion}
              lang={target}
            />
          ))}
        </section>
      )}
    </div>
  )
}

/** The reviewed text; the passages that have a correction are marked. */
export function ReviewedText({
  text,
  feedback,
  target,
}: {
  text: string
  feedback: Feedback
  target?: string
}) {
  const parts: { text: string; marked: boolean }[] = [{ text, marked: false }]
  for (const { quote } of feedback.corrections ?? []) {
    if (!quote) continue
    const index = parts.findIndex((part) => !part.marked && part.text.includes(quote))
    if (index < 0) continue
    const [before, ...rest] = parts[index].text.split(quote)
    parts.splice(
      index,
      1,
      { text: before, marked: false },
      { text: quote, marked: true },
      { text: rest.join(quote), marked: false },
    )
  }
  return (
    <p className="writing-reviewed-text" lang={target} dir="auto">
      {parts.map((part, index) =>
        part.marked ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
      )}
    </p>
  )
}

export function WritingReview({
  session,
  feedback,
  stale,
  target,
}: {
  session: PracticeSession
  feedback: Feedback
  stale: boolean
  target?: string
}) {
  const { t } = useTranslation()
  const { versions } = session.state
  const heading = useRef<HTMLHeadingElement>(null)
  const signature = JSON.stringify(versions.at(-1))
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [signature])
  return (
    <section className="studio-feedback writing-review" aria-labelledby="writing-review-title">
      <h2 ref={heading} tabIndex={-1} id="writing-review-title">
        {t('writingReview.reviewTitle')}
      </h2>
      {stale && (
        <p role="status" className="review-stale">
          {t('writingReview.stale')}
        </p>
      )}
      <p className="writing-task-status" role="status" aria-live="polite">
        {feedback.task_status ? t(`writingReview.${feedback.task_status}`) : feedback.summary}
      </p>
      {feedback.task_status && feedback.editorially_reviewed && feedback.summary && (
        <p>{feedback.summary}</p>
      )}
      <ReviewHighlights good={feedback.strengths[0]} next={feedback.improvements[0]} />
      {!!feedback.corrections?.length && (
        <div className="review-corrections writing-corrections">
          <h3>{t('writingReview.nextEdits')}</h3>
          {feedback.corrections.map((correction, index) => (
            <article key={index}>
              <ReviewChange
                quote={correction.quote}
                suggestion={correction.suggestion}
                lang={target}
              />
              <p>{correction.explanation}</p>
              <small>{t(`writingReview.${correction.kind}`)}</small>
            </article>
          ))}
        </div>
      )}
      <ReviewMore
        strengths={feedback.strengths.slice(1)}
        improvements={feedback.improvements.slice(1, 3)}
      />
      {!!feedback.requirements?.length && (
        <details className="writing-requirement-details">
          <summary>{t('writingReview.taskDetails')}</summary>
          <RequirementRows feedback={feedback} target={target} />
        </details>
      )}
      {feedback.revision_withheld && (
        <p className="studio-note">{t('writingReview.revisionWithheld')}</p>
      )}
      {feedback.revision_needs_review && (
        <p role="status" className="studio-note">
          {t('writingReview.revisionWarning')}
        </p>
      )}
      {feedback.revision && (
        <details>
          <summary>{t('studio.suggestedRevision')}</summary>
          <p className="writing-version-text" lang={target} dir="auto">
            {feedback.revision}
          </p>
        </details>
      )}
      {!!versions.length && (
        <details className="writing-review-history">
          <summary>
            {t('writingReview.history')} ({versions.length})
          </summary>
          <p className="studio-note">{t('writingReview.historyHint')}</p>
          <ol className="timeline">
            {versions.map((version, index) => (
              <li key={index} className={index === versions.length - 1 ? 'is-current' : undefined}>
                <details>
                  <summary>
                    {t('writingReview.reviewNumber', {
                      number:
                        (session.state.evaluation_count ?? versions.length) -
                        versions.length +
                        index +
                        1,
                    })}
                  </summary>
                  <p className="writing-version-text" lang={target} dir="auto">
                    {version.text}
                  </p>
                  <p>
                    {version.feedback.task_status &&
                    (!version.feedback.editorially_reviewed || !version.feedback.summary)
                      ? t(`writingReview.${version.feedback.task_status}`)
                      : version.feedback.summary}
                  </p>
                  <RequirementRows feedback={version.feedback} target={target} />
                </details>
              </li>
            ))}
          </ol>
        </details>
      )}
      <small>{t('studio.feedbackNotice')}</small>
    </section>
  )
}
