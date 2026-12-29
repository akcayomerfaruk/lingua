import { BackControl } from '../components/BackControl'
import { Preparing } from '../components/Preparing'
import { TopicField } from '../components/SetupFields'
import { StudyBackControl } from '../components/StudyBackControl'
import { StudyPageHeading } from '../components/StudyPageHeading'
import { TransientNotice } from '../components/TransientNotice'
import { useTransientPractice } from '../hooks/useTransientPractice'
import { ReadingPage } from './ReadingPage'
import { ReadingHistoryPage } from './ReadingHistoryPage'
import { WritingWorkspace } from '../components/WritingWorkspace'
import { ChatWorkspace } from '../components/ChatWorkspace'
import { ListeningSession, ListeningSetup } from './ListeningPage'
import { ReadingSelect } from '../components/ReadingSelect'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { PracticeHistoryPage } from '../components/PracticeHistoryPage'
import { NavigationIcon } from '../components/NavigationIcon'
import '../reading.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLanguageId } from '../hooks/useCurrentCourse'
import {
  modes,
  isArchivableMode,
  discardUnopenedPractice,
  practiceApi,
  practiceKey,
  hasLivePractice,
  type PracticeMode,
  type PracticeSession,
} from '../api/practice'
import { ApiError } from '../api/client'
import { ErrorNotice } from '../components/ErrorNotice'
import { LEVELS } from '../lib/entryOptions'
import { useNotebookSources } from '../hooks/useNotebookSources'

const SpeakingWorkspace = lazy(() =>
  import('../components/SpeakingWorkspace').then((m) => ({ default: m.SpeakingWorkspace })),
)

export function PracticePage() {
  const location = useLocation()
  const { mode, sessionId, courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
  const courseId = useLanguageId()
  const historyMode = mode === 'listening' || isArchivableMode(mode) ? mode : null
  const historyOpen = historyMode && sessionId === 'history'
  const practiceSessionId =
    mode !== 'reading' && !historyOpen && sessionId ? Number(sessionId) : undefined
  const archivedSession =
    isArchivableMode(mode) && practiceSessionId !== undefined && practiceSessionId > 0
  useTransientPractice(courseId, practiceSessionId)
  const { t } = useTranslation()
  const session = useQuery({
    queryKey: practiceKey(courseId, sessionId, mode),
    queryFn: () => practiceApi.get(courseId, Number(sessionId), mode),
    enabled:
      practiceSessionId !== undefined &&
      (mode === 'listening' || archivedSession || hasLivePractice(courseId, practiceSessionId)) &&
      modes.includes(mode as PracticeMode),
  })
  if (!modes.includes(mode as PracticeMode)) return <Navigate to={`${base}/study`} replace />
  if (mode === 'reading') {
    if (sessionId === 'history') return <ReadingHistoryPage key={courseId} courseId={courseId} />
    return sessionId ? (
      <Navigate to={`${base}/study/reading`} replace />
    ) : (
      <ReadingPage key={courseId} courseId={courseId} />
    )
  }
  if (historyMode && historyOpen)
    return (
      <PracticeHistoryPage
        key={`${courseId}:${historyMode}`}
        courseId={courseId}
        mode={historyMode}
      />
    )
  if (
    mode === 'listening' &&
    !sessionId &&
    new URLSearchParams(location.search).get('view') === 'history'
  ) {
    return <Navigate to={`${base}/study/listening/history`} replace />
  }
  if (mode === 'listening' && !sessionId)
    return <ListeningSetup key={courseId} courseId={courseId} base={`${base}/study/listening`} />
  if (
    sessionId &&
    mode !== 'listening' &&
    !archivedSession &&
    !hasLivePractice(courseId, Number(sessionId))
  )
    return <Navigate to={`${base}/study/${mode}`} replace />
  if (!sessionId)
    return (
      <PracticeSetup key={`${courseId}-${mode}`} mode={mode as PracticeMode} courseId={courseId} />
    )
  if (session.isError)
    return <ErrorNotice onRetry={() => void session.refetch()}>{t('studio.error')}</ErrorNotice>
  if (!session.data) return <p>{t('common.loading')}</p>
  if (archivedSession && (session.data.mode !== mode || !session.data.state.saved_to_history))
    return <Navigate to={`${base}/study/${mode}/history`} replace />
  if (mode === 'listening') {
    const setup = `${base}/study/listening`
    const history = `${setup}/history${location.search}`
    if (session.data.mode !== 'listening') return <Navigate to={history} replace />
    return (
      <ListeningSession
        key={`${courseId}-${sessionId}`}
        initial={session.data}
        courseId={courseId}
        backUrl={location.state?.listeningFromSetup ? setup : history}
      />
    )
  }
  if (mode === 'chat')
    return (
      <ChatWorkspace key={`${courseId}-${sessionId}`} initial={session.data} courseId={courseId} />
    )
  if (mode === 'speaking')
    return (
      <Suspense fallback={<p>{t('common.loading')}</p>}>
        <SpeakingWorkspace
          key={`${courseId}-${sessionId}`}
          initial={session.data}
          courseId={courseId}
        />
      </Suspense>
    )
  return (
    <WritingWorkspace
      key={`${courseId}-${sessionId}`}
      initial={session.data}
      courseId={courseId}
      preparationError={location.state?.preparationError}
    />
  )
}

function PracticeSetup({ mode, courseId }: { mode: PracticeMode; courseId: number }) {
  const { courseSlug } = useParams()
  const base = `/languages/${courseSlug}`
  const { t } = useTranslation()
  const navigate = useNavigate()
  const sources = useNotebookSources()
  const [topic, setTopic] = useState('')
  const [customTopic, setCustomTopic] = useState(false)
  const [level, setLevel] = useState('auto')
  const [writingFormat, setWritingFormat] = useState('essay')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const entering = useRef(false)
  // Raised when a start is given up; what still arrives for it is then thrown away.
  const run = useRef(0)
  useEffect(
    () => () => {
      run.current++
    },
    [],
  )
  function giveUp() {
    run.current++
    setBusy(false)
  }
  async function start() {
    if (busy) return
    if (customTopic && !topic.trim()) {
      setError(t('listening.topicRequired'))
      return
    }
    const currentRun = ++run.current
    const givenUp = () => run.current !== currentRun
    let created: PracticeSession | undefined
    const enter = (state?: object) => {
      entering.current = true
      navigate(`${base}/study/${mode}/${created!.id}`, { state })
    }
    setBusy(true)
    setError('')
    if (mode === 'writing') window.scrollTo({ top: 0 })
    try {
      created = await practiceApi.create(courseId, {
        mode,
        ...sources.request,
        level,
        topic: customTopic ? topic : '',
        writing_format: mode === 'chat' ? null : writingFormat,
      })
      if (mode === 'writing' && !givenUp()) await practiceApi.action(courseId, created, 'generate')
      if (givenUp()) discardUnopenedPractice(courseId, created.id)
      else enter()
    } catch (cause) {
      if (givenUp()) {
        if (created) discardUnopenedPractice(courseId, created.id)
      } else if (created) {
        // The page is there without its task, says why and can ask for it again.
        const code = cause instanceof ApiError && cause.code
        enter({ preparationError: code || 'provider_unavailable' })
      } else {
        setError(t('studio.error'))
        setBusy(false)
      }
    }
  }
  if (busy && mode === 'writing')
    return (
      <div className="studio-setup" data-study-mode={mode}>
        <BackControl className="study-back" onClick={giveUp}>
          {t('common.back')}
        </BackControl>
        <Preparing
          art="history"
          title={t('studio.modes.writing')}
          text={t('writingReview.preparing')}
        />
      </div>
    )
  return (
    <div className="studio-setup study-preparation" data-study-mode={mode}>
      <StudyBackControl to={`${base}/study`} />
      <TransientNotice draft active={!!topic.trim()} allowLeave={() => entering.current} />
      <div className="study-tabbed">
        <StudyPageHeading
          title={t(`studio.modes.${mode}`)}
          description={t(`studio.descriptions.${mode}`)}
          icon={mode}
        >
          <Link
            className="btn-secondary spread-action"
            to={`${base}/study/${mode}/history`}
            aria-disabled={busy || undefined}
            tabIndex={busy ? -1 : undefined}
            onClick={(event) => {
              if (busy) event.preventDefault()
            }}
          >
            <NavigationIcon name="journal" />
            {t('practiceArchive.title', { mode: t(`studio.modes.${mode}`) })}
          </Link>
        </StudyPageHeading>
        <section className="studio-paper">
          <fieldset className="studio-setup-fields" disabled={busy}>
            <TopicField
              custom={customTopic}
              onCustom={setCustomTopic}
              value={topic}
              onChange={setTopic}
            />
            <div className="studio-menu-grid">
              <ReadingSelect
                label={t('studio.level')}
                value={level}
                onChange={setLevel}
                options={['auto', ...LEVELS].map((value) => ({
                  value,
                  label: value === 'auto' ? t('journey.auto') : value,
                }))}
              />
              {mode === 'writing' && (
                <ReadingSelect
                  label={t('journey.format')}
                  value={writingFormat}
                  onChange={setWritingFormat}
                  options={['essay', 'article', 'journal', 'letter', 'opinion'].map((value) => ({
                    value,
                    label: t(`journey.${value}`),
                  }))}
                />
              )}
            </div>
            <ReadingNotebookSources courseId={courseId} sources={sources} />
            {error && <ErrorNotice>{error}</ErrorNotice>}
            <footer className="reading-setup-footer">
              <button
                type="button"
                className="btn-primary spread-action"
                disabled={sources.incomplete}
                onClick={() => void start()}
              >
                {t(busy ? 'common.loading' : `studio.start.${mode}`)}
                <NavigationIcon name="forward" />
              </button>
            </footer>
          </fieldset>
        </section>
      </div>
    </div>
  )
}
