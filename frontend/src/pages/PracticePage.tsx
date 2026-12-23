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
    return (
      <div role="alert">
        <p>{t('studio.error')}</p>
        <button className="btn-secondary" onClick={() => void session.refetch()}>
          {t('insights.retry')}
        </button>
      </div>
    )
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
  const [source, setSource] = useState('free')
  const [topic, setTopic] = useState('')
  const [customTopic, setCustomTopic] = useState(false)
  const [level, setLevel] = useState('auto')
  const [wordSelection, setWordSelection] = useState('auto')
  const [topicSelection, setTopicSelection] = useState('auto')
  const [writingFormat, setWritingFormat] = useState('essay')
  const [wordIds, setWordIds] = useState<number[]>([])
  const [topicIds, setTopicIds] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(true)
  const entering = useRef(false)
  const hasHistory = isArchivableMode(mode)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  async function start() {
    if (busy) return
    if (customTopic && !topic.trim()) {
      setError(t('listening.topicRequired'))
      return
    }
    setBusy(true)
    setError('')
    let created: PracticeSession | undefined
    try {
      const result = await practiceApi.create(courseId, {
        mode,
        source,
        level,
        topic: customTopic ? topic : '',
        word_selection: wordSelection,
        topic_selection: topicSelection,
        writing_format: mode === 'chat' ? null : writingFormat,
        word_ids: wordIds,
        topic_ids: topicIds,
      })
      created = result
      if (!mounted.current) {
        discardUnopenedPractice(courseId, result.id)
        return
      }
      if (mode === 'writing') await practiceApi.action(courseId, result, 'generate')
      if (!mounted.current) {
        discardUnopenedPractice(courseId, result.id)
        return
      }
      entering.current = true
      navigate(`${base}/study/${mode}/${result.id}`)
    } catch (e) {
      if (!mounted.current) {
        if (created) discardUnopenedPractice(courseId, created.id)
        return
      }
      if (mode === 'writing' && created) {
        entering.current = true
        navigate(`${base}/study/${mode}/${created.id}`, {
          state: {
            preparationError:
              e instanceof ApiError ? (e.code ?? 'provider_unavailable') : 'provider_unavailable',
          },
        })
      } else setError(t('studio.error'))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  return (
    <div className="studio-setup study-preparation" data-study-mode={mode}>
      <StudyBackControl to={`${base}/study`} />
      <TransientNotice draft active={!!topic.trim()} allowLeave={() => entering.current} />
      <StudyPageHeading
        title={t(`studio.modes.${mode}`)}
        description={t(`studio.descriptions.${mode}`)}
        icon={mode}
      >
        {hasHistory && (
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
        )}
      </StudyPageHeading>
      <div className="studio-paper">
        <fieldset className="studio-setup-fields" disabled={busy}>
          <section className="reading-topic-choice" aria-label={t('reading.topic')}>
            <div className="reading-topic-heading">
              <span>{t('reading.topic')}</span>
              <div className="reading-topic-modes" role="group" aria-label={t('reading.topic')}>
                <button
                  type="button"
                  aria-pressed={!customTopic}
                  className={!customTopic ? 'is-active' : ''}
                  onClick={() => setCustomTopic(false)}
                >
                  {t('reading.topicAutomatic')}
                </button>
                <button
                  type="button"
                  aria-pressed={customTopic}
                  aria-controls="studio-custom-topic"
                  className={customTopic ? 'is-active' : ''}
                  onClick={() => setCustomTopic(true)}
                >
                  {t('reading.topicCustom')}
                </button>
              </div>
            </div>
            {customTopic && (
              <input
                id="studio-custom-topic"
                className="reading-topic-input"
                aria-label={t('reading.topic')}
                maxLength={500}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={t('reading.topicPlaceholder')}
              />
            )}
          </section>
          <div className="studio-menu-grid">
            <ReadingSelect
              label={t('studio.level')}
              value={level}
              onChange={setLevel}
              options={['auto', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((value) => ({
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
          <ReadingNotebookSources
            mode={mode}
            courseId={courseId}
            source={source}
            setSource={setSource}
            wordMode={wordSelection}
            setWordMode={setWordSelection}
            topicMode={topicSelection}
            setTopicMode={setTopicSelection}
            wordIds={wordIds}
            setWordIds={setWordIds}
            topicIds={topicIds}
            setTopicIds={setTopicIds}
          />
          {error && <p role="alert">{error}</p>}
          <footer className="study-setup-actions">
            <p className="studio-note" role={busy ? 'status' : undefined}>
              {t(
                mode === 'writing'
                  ? busy
                    ? 'writingReview.preparing'
                    : level === 'auto'
                      ? 'writingReview.autoLevelHint'
                      : 'studio.independent'
                  : 'studio.independent',
              )}
            </p>
            <button
              className="btn-primary spread-action"
              disabled={busy}
              onClick={() => void start()}
            >
              {t(busy ? 'common.loading' : `studio.start.${mode}`)}
            </button>
          </footer>
        </fieldset>
      </div>
    </div>
  )
}
