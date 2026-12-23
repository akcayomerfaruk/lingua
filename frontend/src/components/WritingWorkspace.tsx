import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { aiSettingsApi } from '../api/aiModels'
import type { PracticeSession } from '../api/practice'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { PracticeFinishDialog } from './PracticeFinishDialog'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { WritingWorkshop } from './WritingWorkshop'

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
  return (
    <div className="studio-workspace writing-workspace" data-study-mode="writing">
      <div className="studio-topline">
        <StudyBackControl to={state.saved_to_history ? practice.historyUrl : practice.base} />
        <div className="studio-session-meta">
          {state.level && <span className="session-status notebook-entry-chip">{state.level}</span>}
          <span className="session-status" data-active={active}>
            {t(active ? 'studio.active' : 'studio.completed')}
          </span>
        </div>
      </div>
      <header className="studio-session-heading">
        <p>{t('studio.modes.writing')}</p>
        <h1
          className="desk-title session-title"
          lang={state.assignment?.title || state.material?.title ? target : undefined}
          dir="auto"
        >
          {state.history_title ||
            state.assignment?.title ||
            state.material?.title ||
            state.topic ||
            t('studio.blankPage')}
        </h1>
        {state.words.length > 0 && (
          <div className="studio-vocabulary">
            {state.words.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>
        )}
      </header>
      {session.id < 0 && (
        <TransientNotice active={active} allowLeave={() => practice.leaving.current} />
      )}
      {error && !finishOpen && (
        <div className="studio-error" role="alert">
          {error}{' '}
          {canRetry && (
            <button className="btn-secondary" disabled={busy} onClick={() => retry.current?.()}>
              {t('insights.retry')}
            </button>
          )}{' '}
          <Link to="/settings">{t('studio.settings')}</Link>
        </div>
      )}
      {finishOpen && (
        <PracticeFinishDialog
          busy={busy}
          error={error}
          onClose={() => setFinishOpen(false)}
          onFinish={(archive) => attempt('finish', () => practice.finish(archive, { text }))}
        />
      )}
      <div className="studio-paper">
        <WritingWorkshop
          session={session}
          text={text}
          busy={busy}
          saved={saved}
          target={target}
          onEdit={edit}
          onEvaluate={() => submit('evaluate', { text })}
          onGenerate={() => submit('generate')}
          onHint={() => submit('hint')}
        />
      </div>
      <div className="studio-actions">
        {active && (
          <button
            className="btn-secondary"
            disabled={busy}
            onClick={() => {
              setError('')
              setFinishOpen(true)
            }}
          >
            {t('studio.finish')}
          </button>
        )}
      </div>
      <section className="studio-carry">
        <h2>{t('studio.continueWith')}</h2>
        <p>{t('studio.optional')}</p>
        <div className="studio-actions">
          {(['chat', 'speaking'] as const).map((mode) => (
            <button
              className="btn-secondary"
              key={mode}
              disabled={busy}
              onClick={() => void carry(mode)}
            >
              {t(`studio.modes.${mode}`)}
            </button>
          ))}
        </div>
      </section>
      {active && settings.data && (
        <p className="studio-model">
          {t('studio.selectedModel')} · {state.active_model || settings.data.text.models[0]} ·{' '}
          <Link to="/settings">{t('studio.settings')}</Link>
        </p>
      )}
    </div>
  )
}
