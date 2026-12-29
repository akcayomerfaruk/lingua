import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { ApiError, fetchFile } from '../api/client'
import {
  getPreparedListeningAudio,
  practiceApi,
  practiceKey,
  practicePath,
  type PracticeSession,
} from '../api/practice'
import { renderStudyPassage, usePassageCollection } from '../hooks/usePassageCollection'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useSpokenSentence } from '../hooks/useSpokenSentence'
import { AudioPlayer } from './AudioPlayer'
import { NavigationIcon } from './NavigationIcon'
import { Modal } from './Modal'
import { StudyBackControl } from './StudyBackControl'
import { StudyTabs } from './StudyTabs'
import { StudyQuestions, type QuestionChecks, type StudyAnswer } from './StudyQuestions'
import { ErrorNotice } from './ErrorNotice'

type Progress = { selections?: (number | null)[]; position?: number; speed?: number }

const scrollBehavior = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'

export function ListeningStudy({
  initial,
  courseId,
  backUrl,
}: {
  initial: PracticeSession
  courseId: number
  backUrl: string
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [session, setSession] = useState(initial)
  const current = useRef(initial)
  const mounted = useRef(false)
  const queue = useRef(Promise.resolve())
  // The text stays out of sight until it is asked for.
  const [tab, setTab] = useState<'questions' | 'text'>(
    initial.state.material?.questions.length ? 'questions' : 'text',
  )
  const [evidence, setEvidence] = useState<{ index: number; quote: string } | null>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const [audioUrl, setAudioUrl] = useState('')
  const [audioError, setAudioError] = useState(false)
  const [reloads, setReloads] = useState(0)
  const [speed, setSpeed] = useState(initial.state.audio_speed ?? 1)
  const lastPosition = useRef(initial.state.audio_position ?? 0)
  const pendingProgress = useRef<Progress | null>(null)
  const [progressError, setProgressError] = useState(false)
  const [answers, setAnswers] = useState<(number | null)[]>(initial.state.selections ?? [])
  const [checks, setChecks] = useState<QuestionChecks>({})
  const { state } = session
  const material = state.material!
  const targetCode = useCurrentCourse()?.target_language.code
  const errorMessage = (error: unknown) =>
    t(`studio.errors.${error instanceof ApiError ? error.code : 'provider_unavailable'}`, {
      defaultValue: t('studio.error'),
    })
  const collection = usePassageCollection(
    courseId,
    material.passage,
    targetCode,
    errorMessage,
    tab === 'text',
  )
  const { passageRef, count, saving, saveError, save } = collection
  useSpokenSentence({
    audio: audioRef,
    url: audioUrl,
    text: material.passage,
    language: targetCode,
    container: passageRef,
    active: tab === 'text',
  })
  const hasUnsaved = count > 0 || progressError
  const blocker = useBlocker(hasUnsaved)
  const results = material.questions.map((question, index): StudyAnswer | null => {
    const result = state.results?.[index] ?? state.listening_checks?.[index]
    return result
      ? {
          ...result,
          answer: question.answer,
          evidence: question.evidence,
          explanation: question.option_feedback?.[result.selected] ?? question.explanation,
        }
      : null
  })

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (!hasUnsaved) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasUnsaved])
  useEffect(() => {
    if (!initial.has_audio) return
    const controller = new AbortController()
    let url = ''
    const prepared = reloads === 0 ? getPreparedListeningAudio(courseId, initial.id) : undefined
    const audio = prepared
      ? Promise.resolve(prepared)
      : fetchFile(`${practicePath(courseId, 'listening')}/${initial.id}/audio`, {
          signal: controller.signal,
        }).then((response) => response.blob())
    void audio
      .then((blob) => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(blob)
        setAudioUrl(url)
      })
      .catch(() => {
        if (!controller.signal.aborted) setAudioError(true)
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [courseId, initial.id, initial.has_audio, reloads])
  useEffect(() => {
    if (!evidence) return
    const target = passageRef.current?.querySelector('mark') ?? passageRef.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
  }, [evidence, passageRef])

  function update(next: PracticeSession) {
    current.current = next
    qc.setQueryData(practiceKey(courseId, next.id, 'listening'), next)
    if (mounted.current) setSession(next)
  }

  function persist(action: 'listening_progress' | 'listening_answer', input: object) {
    const operation = queue.current.then(async () => {
      try {
        update(await practiceApi.action(courseId, current.current, action, input))
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'stale_session') throw error
        update(await practiceApi.get(courseId, initial.id, 'listening'))
        update(await practiceApi.action(courseId, current.current, action, input))
      }
    })
    queue.current = operation.catch(() => {})
    return operation
  }

  function saveProgress(update: Progress) {
    const snapshot = { ...pendingProgress.current, ...update }
    pendingProgress.current = snapshot
    void persist('listening_progress', snapshot)
      .then(() => {
        if (pendingProgress.current === snapshot) {
          pendingProgress.current = null
          if (mounted.current) setProgressError(false)
        }
      })
      .catch(() => {
        if (pendingProgress.current === snapshot && mounted.current) setProgressError(true)
      })
  }

  function audioProgress(force = false) {
    const audio = audioRef.current
    if (!audio || (!force && Math.abs(audio.currentTime - lastPosition.current) < 5)) return
    lastPosition.current = audio.currentTime
    saveProgress({ position: audio.currentTime, speed: audio.playbackRate })
  }

  function choose(index: number, option: number) {
    const selections = material.questions.map((_, i) =>
      i === index ? option : (answers[i] ?? null),
    )
    setAnswers(selections)
    saveProgress({ selections })
  }

  async function checkAnswer(index: number) {
    const option = answers[index]
    if (option == null || checks[index]?.pending || results[index]) return
    setChecks((value) => ({ ...value, [index]: { pending: true } }))
    try {
      await persist('listening_answer', { question_index: index, option_index: option })
      void qc.invalidateQueries({ queryKey: ['practice-history', courseId] })
      if (current.current.status === 'completed')
        void qc.invalidateQueries({ queryKey: ['languages', courseId] })
      // Checked choices are already durable. Keep any failed playback update available for retry.
      const progress = pendingProgress.current
      if (current.current.status === 'completed' && progress?.selections) {
        if (progress.position !== undefined || progress.speed !== undefined) {
          saveProgress({ selections: undefined })
        } else {
          pendingProgress.current = null
          if (mounted.current) setProgressError(false)
        }
      }
      if (mounted.current) setChecks((value) => ({ ...value, [index]: { pending: false } }))
    } catch (error) {
      if (mounted.current)
        setChecks((value) => ({
          ...value,
          [index]: { pending: false, error: errorMessage(error) },
        }))
    }
  }

  function reloadAudio() {
    setAudioError(false)
    setAudioUrl('')
    setReloads((value) => value + 1)
  }

  function returnToQuestion() {
    const index = evidence?.index
    setTab('questions')
    setEvidence(null)
    requestAnimationFrame(() => {
      const feedback = document.getElementById(`listening-questions-feedback-${index}`)
      feedback?.focus({ preventScroll: true })
      feedback?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
    })
  }

  return (
    <div className="reading-page listening-study">
      <StudyBackControl to={backUrl} />
      <div className="open-book listening-book">
        <section className="book-side listening-player" aria-labelledby="listening-title">
          <div className="book-fixed">
            <header className="listening-title">
              <p className="book-kicker">
                {t('studio.modes.listening')}
                {state.level && (
                  <span
                    className="lesson-level session-status reading-paper-level"
                    aria-label={`${t('reading.level')} ${state.level}`}
                  >
                    {state.level}
                  </span>
                )}
              </p>
              <h1 className="session-title" id="listening-title" lang={targetCode} dir="auto">
                {material.title}
              </h1>
            </header>
            {!initial.has_audio ? (
              <p className="reading-muted">{t('listening.noAudio')}</p>
            ) : audioUrl ? (
              <AudioPlayer
                key={audioUrl}
                src={audioUrl}
                title={material.title}
                audioRef={audioRef}
                speed={speed}
                position={state.audio_position ?? 0}
                onProgress={audioProgress}
                onSpeed={setSpeed}
                onReload={reloadAudio}
              />
            ) : audioError ? (
              <ErrorNotice onRetry={reloadAudio}>{t('audioPlayer.error')}</ErrorNotice>
            ) : (
              <p role="status">{t('common.loading')}</p>
            )}
            {progressError && (
              <ErrorNotice onRetry={() => saveProgress({})}>{t('listening.saveError')}</ErrorNotice>
            )}
          </div>
        </section>
        <section className="book-page">
          <div className="book-tabs">
            <StudyTabs
              label={material.title}
              value={tab}
              onChange={(next) => {
                setTab(next)
                setEvidence(null)
                window.getSelection()?.removeAllRanges()
              }}
              options={[
                ...(material.questions.length
                  ? [{ value: 'questions' as const, label: t('reading.questions') }]
                  : []),
                { value: 'text' as const, label: t('listening.transcript') },
              ]}
            />
            {collection.button}
          </div>
          <div hidden={tab !== 'questions'} className="content-appear">
            <StudyQuestions
              id="listening-questions"
              questions={material.questions}
              results={results}
              answers={answers}
              checks={checks}
              targetCode={targetCode}
              disabled={session.status !== 'active'}
              onChoose={choose}
              checkAnswer={checkAnswer}
              showEvidence={(index, quote) => {
                setTab('text')
                setEvidence({ index, quote })
              }}
            />
          </div>
          <div
            id="listening-transcript"
            hidden={tab !== 'text'}
            ref={passageRef}
            tabIndex={0}
            lang={targetCode}
            dir="auto"
            className="reading-passage listening-source content-appear"
          >
            {renderStudyPassage(material.passage, evidence?.quote)}
          </div>
        </section>
      </div>
      {evidence && (
        <button
          type="button"
          className="btn-secondary reading-evidence-return"
          onClick={returnToQuestion}
        >
          <NavigationIcon name="down" />
          {t('reading.backToQuestion')}
        </button>
      )}
      {collection.controls}
      {blocker.state === 'blocked' && (
        <Modal
          title={t(count ? 'reading.unsavedTitle' : 'reliability.discardDraft')}
          onClose={() => {
            if (!saving) blocker.reset()
          }}
          className="reading-dialog"
        >
          <p>{count ? t('reading.unsavedHint', { count }) : t('listening.saveError')}</p>
          {saveError && <ErrorNotice>{saveError}</ErrorNotice>}
          <div className="reading-exit-actions">
            {count > 0 && (
              <button
                type="button"
                className="btn-ghost"
                disabled={saving}
                onClick={() => blocker.reset()}
              >
                {t('reading.return')}
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              disabled={saving}
              onClick={() => blocker.proceed()}
            >
              {t('reading.discardExit')}
            </button>
            {count > 0 ? (
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={() =>
                  void save(() => {
                    if (progressError) blocker.reset()
                    else blocker.proceed()
                  })
                }
              >
                {t('reading.saveNotebook')}
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={() => blocker.reset()}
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
