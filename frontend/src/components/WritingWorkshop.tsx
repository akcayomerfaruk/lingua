import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Feedback, PracticeSession } from '../api/practice'
import '../writing.css'

function RequirementRows({ feedback, target }: { feedback: Feedback; target?: string }) {
  const { t } = useTranslation()
  return (
    <div className="writing-review-requirements">
      {feedback.requirements?.map((row) => (
        <div className="writing-requirement" key={row.requirement}>
          <h3>{row.requirement}</h3>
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

export function WritingWorkshop({
  session,
  text,
  busy,
  saved,
  target,
  onEdit,
  onEvaluate,
  onGenerate,
  onHint,
}: {
  session: PracticeSession
  text: string
  busy: boolean
  saved: boolean
  target?: string
  onEdit: (value: string) => void
  onEvaluate: () => void
  onGenerate: () => void
  onHint: () => void
}) {
  const { t } = useTranslation()
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const { assignment, feedback, versions } = session.state
  const active = session.status === 'active'
  const count = text.trim() ? text.trim().split(/\s+/).length : 0
  const [taskOpen, setTaskOpen] = useState(() => window.matchMedia('(min-width: 56.25rem)').matches)
  const signature = JSON.stringify(versions.at(-1))
  const previousReview = useRef(signature)
  useEffect(() => {
    if (previousReview.current !== signature) {
      previousReview.current = signature
      resultHeading.current?.focus({ preventScroll: true })
      resultHeading.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  }, [signature])
  const stale = !!feedback && text !== versions.at(-1)?.text
  return (
    <div className="writing-workshop">
      <aside className="writing-task">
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
            {active && (
              <button className="btn-secondary" disabled={busy} onClick={onGenerate}>
                {t('journey.writingPrompt')}
              </button>
            )}
          </>
        )}
        {active && (
          <button
            className="btn-secondary spread-action writing-hint-button"
            disabled={busy}
            onClick={onHint}
          >
            {t('studio.hint')}
          </button>
        )}
        {session.state.hint && (
          <aside className="studio-hint" role="status">
            {session.state.hint}
          </aside>
        )}
      </aside>
      <div className="writing-main">
        <div className="writing-draft-sheet">
          <label className="studio-editor-label">
            {t('studio.yourWriting')}
            <textarea
              className="studio-editor"
              lang={target}
              dir="auto"
              rows={7}
              maxLength={20000}
              value={text}
              disabled={!active || busy}
              onChange={(event) => onEdit(event.target.value)}
              placeholder={t('studio.writePlaceholder')}
            />
          </label>
          <div className="studio-editor-status">
            <span role="status">
              {t(saved ? 'writingReview.sessionSaved' : 'studio.draftLocal')}
            </span>
            <span>
              {t('writingReview.wordCount', { count })}
              {assignment?.min_words != null &&
                ` / ${assignment.min_words}–${assignment.max_words}`}
            </span>
          </div>
          {active && (
            <div className="writing-evaluate-actions">
              {count < 5 && <p className="studio-note">{t('writingReview.startHint')}</p>}
              <button
                className="btn-primary spread-action"
                disabled={busy || !text.trim() || (!!feedback && !stale)}
                onClick={onEvaluate}
              >
                {t(busy ? 'common.loading' : 'studio.evaluate')}
              </button>
            </div>
          )}
        </div>
        {feedback && (
          <section
            className="studio-feedback writing-review"
            aria-labelledby="writing-review-title"
          >
            <h2 ref={resultHeading} tabIndex={-1} id="writing-review-title">
              {t('writingReview.reviewTitle')}
            </h2>
            {stale && (
              <p role="status" className="writing-stale">
                {t('writingReview.stale')}
              </p>
            )}
            <p className="writing-task-status" role="status" aria-live="polite">
              {feedback.task_status ? t(`writingReview.${feedback.task_status}`) : feedback.summary}
            </p>
            {feedback.task_status && feedback.editorially_reviewed && feedback.summary && (
              <p>{feedback.summary}</p>
            )}
            {!!feedback.strengths.length && (
              <div className="writing-strengths">
                <h3>{t('studio.strengths')}</h3>
                <ul>
                  {feedback.strengths.map((value) => (
                    <li key={value}>{value}</li>
                  ))}
                </ul>
              </div>
            )}
            {!!feedback.corrections?.length && (
              <div className="writing-corrections">
                <h3>{t('writingReview.nextEdits')}</h3>
                {feedback.corrections.map((correction, index) => (
                  <article key={index}>
                    <span className="writing-correction-kind">
                      {t(`writingReview.${correction.kind}`)}
                    </span>
                    <div className="writing-correction-pair">
                      <div>
                        <small>{t('writingReview.original')}</small>
                        <blockquote lang={target} dir="auto">
                          {correction.quote}
                        </blockquote>
                      </div>
                      <div>
                        <small>{t('writingReview.replacement')}</small>
                        <p lang={target} dir="auto">
                          {correction.suggestion}
                        </p>
                      </div>
                    </div>
                    <p>{correction.explanation}</p>
                  </article>
                ))}
              </div>
            )}
            {!!feedback.improvements.length && (
              <div>
                <h3>{t('studio.improvements')}</h3>
                <ul>
                  {feedback.improvements.slice(0, 3).map((value) => (
                    <li key={value}>{value}</li>
                  ))}
                </ul>
              </div>
            )}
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
                <p className="studio-passage" lang={target} dir="auto">
                  {feedback.revision}
                </p>
              </details>
            )}
            <small>{t('studio.feedbackNotice')}</small>
          </section>
        )}
        {!!versions.length && (
          <details className="writing-review-history">
            <summary>
              {t('writingReview.history')} ({versions.length})
            </summary>
            <p className="studio-note">{t('writingReview.historyHint')}</p>
            {versions.map((version, index) => (
              <details key={index}>
                <summary>
                  {t('writingReview.reviewNumber', {
                    number:
                      (session.state.evaluation_count ?? versions.length) -
                      versions.length +
                      index +
                      1,
                  })}
                </summary>
                <p className="studio-passage" lang={target} dir="auto">
                  {version.text}
                </p>
                <p>
                  {version.feedback.summary ||
                    (version.feedback.task_status
                      ? t(`writingReview.${version.feedback.task_status}`)
                      : '')}
                </p>
                <RequirementRows feedback={version.feedback} target={target} />
              </details>
            ))}
          </details>
        )}
      </div>
    </div>
  )
}
