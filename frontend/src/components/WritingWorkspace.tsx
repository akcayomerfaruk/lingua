import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ErrorNotice } from './ErrorNotice'
import { aiSettingsApi } from '../api/aiModels'
import type { PracticeSession } from '../api/practice'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { usePracticeDraft } from '../hooks/usePracticeDraft'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { PracticeBook, PracticeCarry, PracticeFoot, PracticeHead } from './PracticeBook'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { ReviewedText, WritingReview, WritingTask } from './WritingWorkshop'

/** A writing in progress or in the history; it is saved while typing. */
export function WritingWorkspace({
  initial,
  courseId,
  preparationError,
}: {
  initial: PracticeSession
  courseId: number
  preparationError?: string
}) {
  const target = useCurrentCourse()?.target_language.code
  const { t } = useTranslation()
  const [withoutTask] = useState(!!preparationError && !initial.state.assignment)
  const practice = usePracticeSession(initial, courseId, {
    initialError: withoutTask ? preparationError : undefined,
  })
  const { session, active, busy, error, act, run } = practice
  const state = session.state
  const draft = usePracticeDraft(practice)
  const { text } = draft
  const settings = useQuery({
    queryKey: ['ai-settings'],
    queryFn: aiSettingsApi.read,
    enabled: active,
  })
  // A finished writing opens at its review, unless the text was changed afterwards.
  const [reviewing, setReviewing] = useState(
    initial.status !== 'active' &&
      !!initial.state.feedback &&
      initial.state.draft === initial.state.versions.at(-1)?.text,
  )
  const retry = useRef(() => submit('generate'))
  const [canRetry, setCanRetry] = useState(withoutTask)

  /** Runs a task that the retry button can repeat as it is. */
  function attempt(name: string, task: () => Promise<void>) {
    retry.current = () => void run(name, task)
    setCanRetry(true)
    retry.current()
  }
  function submit(name: 'generate' | 'evaluate') {
    // A new press is a new step; only the retry button repeats the last one.
    practice.forgetRequest(name)
    attempt(name, async () => {
      await draft.save()
      await act(name, { request_id: practice.requestId(name) })
      if (name === 'evaluate') setReviewing(true)
    })
  }
  const finish = () => attempt('finish', () => practice.finish({ text }))
  function carry(mode: 'chat' | 'speaking') {
    if (busy) return
    attempt('carry', async () => {
      if (active) await draft.save()
      await practice.open({
        mode,
        source: 'free',
        level: state.level || 'auto',
        material: state.material?.passage || text || state.input_material,
      })
    })
  }
  const feedback = state.feedback
  const stale = !!feedback && text !== state.versions.at(-1)?.text
  const count = text.trim() ? text.trim().split(/\s+/).length : 0
  return (
    <div className="writing-workspace" data-study-mode="writing">
      <StudyBackControl to={practice.backUrl} />
      <TransientNotice draft active={active && draft.status === 'failed'} />
      {error && (
        <ErrorNotice
          onRetry={canRetry && !busy ? () => retry.current() : undefined}
          action={<Link to="/settings">{t('studio.settings')}</Link>}
        >
          {error}
        </ErrorNotice>
      )}
      <PracticeBook
        label={t(reviewing ? 'writingReview.reviewTitle' : 'studio.modes.writing')}
        head={
          <PracticeHead
            mode="writing"
            title={
              state.history_title ||
              state.assignment?.title ||
              state.material?.title ||
              state.topic ||
              t('studio.blankPage')
            }
            lang={state.assignment?.title || state.material?.title ? target : undefined}
            level={state.level}
            active={active}
            words={state.words}
          />
        }
        side={
          <WritingTask
            session={session}
            busy={busy}
            stale={stale}
            target={target}
            onGenerate={() => submit('generate')}
          />
        }
        sideActions={
          active && (
            <button className="btn-secondary" disabled={busy} onClick={finish}>
              {t('studio.finish')}
            </button>
          )
        }
        work={
          <>
            <label className="writing-sheet">
              <span className="book-kicker">{t('studio.yourWriting')}</span>
              <textarea
                className="studio-editor ruled"
                lang={target}
                dir="auto"
                rows={9}
                maxLength={20000}
                value={text}
                disabled={!active || busy}
                onChange={(event) => draft.edit(event.target.value)}
                placeholder={t('studio.writePlaceholder')}
              />
            </label>
            <div className="writing-status">
              <span role="status">
                {(text || draft.status !== 'saved') &&
                  t(
                    {
                      saved: 'studio.settingsSaved',
                      waiting: 'studio.draftLocal',
                      failed: 'chat.draftLocal',
                    }[draft.status],
                  )}
              </span>
              <span>
                {t('writingReview.wordCount', { count })}
                {state.assignment?.min_words != null &&
                  ` / ${state.assignment.min_words}–${state.assignment.max_words}`}
              </span>
            </div>
            {active && count < 5 && <p className="studio-note">{t('writingReview.startHint')}</p>}
            <div className="book-actions">
              {feedback && (
                <button
                  className={active && stale ? 'btn-secondary' : 'btn-primary'}
                  onClick={() => setReviewing(true)}
                >
                  {t('studio.openReview')}
                </button>
              )}
              {active && (!feedback || stale) && (
                <button
                  className="btn-primary"
                  disabled={busy || !text.trim()}
                  onClick={() => submit('evaluate')}
                >
                  {t(busy ? 'common.loading' : 'studio.evaluate')}
                </button>
              )}
            </div>
          </>
        }
        reviewing={reviewing}
        text={
          feedback && (
            <ReviewedText
              text={state.versions.at(-1)?.text ?? text}
              feedback={feedback}
              target={target}
            />
          )
        }
        review={
          feedback && (
            <>
              <WritingReview session={session} feedback={feedback} stale={stale} target={target} />
              <div className="book-actions">
                <button className="btn-secondary" onClick={() => setReviewing(false)}>
                  {t('studio.backTo.writing')}
                </button>
                {active && (
                  <button className="btn-primary" disabled={busy} onClick={finish}>
                    {t('studio.finish')}
                  </button>
                )}
              </div>
            </>
          )
        }
      />
      <PracticeFoot
        action={<PracticeCarry modes={['chat', 'speaking']} disabled={busy} onCarry={carry} />}
      >
        {active && settings.data && (
          <p>
            {t('studio.selectedModel')} · {state.active_model || settings.data.text.models[0]} ·{' '}
            <Link to="/settings">{t('studio.settings')}</Link>
          </p>
        )}
      </PracticeFoot>
    </div>
  )
}
