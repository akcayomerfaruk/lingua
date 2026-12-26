import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ErrorNotice } from './ErrorNotice'
import { aiSettingsApi } from '../api/aiModels'
import type { PracticeSession } from '../api/practice'
import { useWideScreen } from '../hooks/useWideScreen'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { NavigationIcon } from './NavigationIcon'
import { PracticeBook, PracticeCarry, PracticeFoot, PracticeHead } from './PracticeBook'
import { PracticeFinishDialog } from './PracticeFinishDialog'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { ReviewedText, WritingReview, WritingTask } from './WritingWorkshop'

/** A writing in progress or in the archive; the draft is saved while typing. */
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
  const practice = usePracticeSession(initial, courseId, { initialError: preparationError })
  const { session, current, active, busy, error, setError, act, run } = practice
  const state = session.state
  const [text, setText] = useState(initial.state.draft)
  const latestText = useRef(text)
  const [saved, setSaved] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const settings = useQuery({
    queryKey: ['ai-settings'],
    queryFn: aiSettingsApi.read,
    enabled: active,
  })
  const [finishOpen, setFinishOpen] = useState(false)
  const [archive, setArchive] = useState(false)
  // A finished writing opens at its review, unless the text was changed afterwards.
  const [reviewing, setReviewing] = useState(
    initial.status !== 'active' &&
      !!initial.state.feedback &&
      initial.state.draft === initial.state.versions.at(-1)?.text,
  )
  const retry = useRef<(() => void) | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  function stopTimer() {
    if (timer.current) clearTimeout(timer.current)
  }
  function markSaved() {
    if (latestText.current === current.current.state.draft) setSaved(true)
  }
  async function saveDraft() {
    // Read when it runs: the text may have changed since a failed attempt.
    const latest = latestText.current
    if (latest !== current.current.state.draft) await act('draft', { text: latest })
  }
  function edit(value: string) {
    setText(value)
    latestText.current = value
    setSaved(false)
    stopTimer()
    timer.current = setTimeout(() => {
      setError('')
      void act('draft', { text: value }).then(markSaved).catch(practice.fail)
    }, 900)
  }
  /** Runs a task that the retry button can repeat as it is. */
  function attempt(name: string, task: () => Promise<void>) {
    const start = () => {
      stopTimer()
      void run(name, task)
    }
    retry.current = start
    setCanRetry(true)
    start()
  }
  function submit(name: 'generate' | 'hint' | 'evaluate', extra: object = {}) {
    // A new press is a new step; only the retry button repeats the last one.
    practice.forgetRequest(name)
    attempt(name, async () => {
      await saveDraft()
      await act(name, { ...extra, request_id: practice.requestId(name) })
      markSaved()
      if (name === 'evaluate') setReviewing(true)
    })
  }
  async function carry(mode: 'chat' | 'speaking') {
    if (busy || !(await practice.confirmLeave())) return
    attempt('carry', async () => {
      if (active) await saveDraft()
      await practice.open({
        mode,
        source: 'free',
        level: state.level || 'auto',
        material: state.material?.passage || text || state.input_material,
      })
    })
  }
  const wide = useWideScreen()
  const hint = state.hint && (
    <p className="book-hint studio-hint" role="status">
      {state.hint}
    </p>
  )
  const feedback = state.feedback
  const stale = !!feedback && text !== state.versions.at(-1)?.text
  const count = text.trim() ? text.trim().split(/\s+/).length : 0
  const openFinish = () => {
    setError('')
    setFinishOpen(true)
  }
  return (
    <div className="writing-workspace" data-study-mode="writing">
      <StudyBackControl to={state.saved_to_history ? practice.historyUrl : practice.base} />
      {session.id < 0 && (
        <TransientNotice active={active} allowLeave={() => practice.leaving.current} />
      )}
      {error && !finishOpen && (
        <ErrorNotice
          onRetry={canRetry && !busy ? () => retry.current?.() : undefined}
          action={<Link to="/settings">{t('studio.settings')}</Link>}
        >
          {error}
        </ErrorNotice>
      )}
      {finishOpen && (
        <PracticeFinishDialog
          archive={archive}
          onArchive={setArchive}
          busy={busy}
          error={error}
          onClose={() => setFinishOpen(false)}
          onFinish={() => attempt('finish', () => practice.finish(archive, { text }))}
        />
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
          <>
            <WritingTask
              session={session}
              busy={busy}
              stale={stale}
              target={target}
              onGenerate={() => submit('generate')}
            />
            {wide && hint}
          </>
        }
        sideActions={
          active && (
            <button className="btn-secondary" disabled={busy} onClick={openFinish}>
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
                onChange={(event) => edit(event.target.value)}
                placeholder={t('studio.writePlaceholder')}
              />
            </label>
            <div className="writing-status">
              <span role="status">
                {t(saved ? 'writingReview.sessionSaved' : 'studio.draftLocal')}
              </span>
              <span>
                {t('writingReview.wordCount', { count })}
                {state.assignment?.min_words != null &&
                  ` / ${state.assignment.min_words}–${state.assignment.max_words}`}
              </span>
            </div>
            {active && count < 5 && <p className="studio-note">{t('writingReview.startHint')}</p>}
            {!wide && hint}
            <div className="book-actions">
              {active && (
                <button
                  className="btn-secondary writing-hint-button"
                  disabled={busy}
                  onClick={() => submit('hint')}
                >
                  <NavigationIcon name="hint" />
                  {t('studio.hint')}
                </button>
              )}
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
                  onClick={() => submit('evaluate', { text })}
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
                  <button className="btn-primary" disabled={busy} onClick={openFinish}>
                    {t('studio.finish')}
                  </button>
                )}
              </div>
            </>
          )
        }
      />
      <PracticeFoot
        action={
          <PracticeCarry
            modes={['chat', 'speaking']}
            disabled={busy}
            onCarry={(mode) => void carry(mode)}
          />
        }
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
