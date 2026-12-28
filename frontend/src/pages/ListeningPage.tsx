import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  practiceApi,
  practiceKey,
  prepareListening,
  type ListeningStage,
  type PracticeSession,
} from '../api/practice'
import { BackControl } from '../components/BackControl'
import { ListeningStudy } from '../components/ListeningStudy'
import { NavigationIcon } from '../components/NavigationIcon'
import { OwnPassageFields, PassageSettings } from '../components/PassageEntry'
import { LengthField, TopicField } from '../components/SetupFields'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { StudyBackControl } from '../components/StudyBackControl'
import { TextSourceTabs } from '../components/StudyTabs'
import { StudyPageHeading } from '../components/StudyPageHeading'
import { MessageBook } from '../components/NotebookMessage'
import { TransientNotice } from '../components/TransientNotice'
import { formatPlaybackTime } from '../lib/playback'
import { ErrorNotice } from '../components/ErrorNotice'
import { Preparing } from '../components/Preparing'

type DurationCheck = NonNullable<PracticeSession['state']['listening_duration_check']>
const durations = [
  { seconds: 30, label: 'tiny' },
  { seconds: 60, label: 'short' },
  { seconds: 120, label: 'medium' },
  { seconds: 180, label: 'long' },
  { seconds: 300, label: 'extended' },
]

function ListeningPreparation({
  title,
  stage,
  error,
  durationCheck,
  onRetry,
  onAccept,
}: {
  title: string
  stage: ListeningStage | null
  error: string
  durationCheck: DurationCheck | null
  onRetry: () => void
  onAccept: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="listening-preparation">
      {stage ? (
        <Preparing art="history" title={title} text={t(`listening.preparing.${stage}`)} />
      ) : (
        <MessageBook
          art={error ? 'error' : 'history'}
          even={false}
          level="h1"
          role={error ? 'alert' : durationCheck ? 'status' : undefined}
          title={title}
          text={
            error ||
            (durationCheck
              ? t('listening.durationDifference', {
                  target: formatPlaybackTime(durationCheck.target),
                  actual: formatPlaybackTime(durationCheck.actual),
                })
              : undefined)
          }
        >
          {durationCheck ? (
            <button type="button" className="btn-primary" onClick={onAccept}>
              {t('listening.acceptDuration')}
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onRetry}>
              {t(error ? 'insights.retry' : 'listening.start')}
            </button>
          )}
        </MessageBook>
      )}
    </div>
  )
}

export function ListeningSetup({ courseId, base }: { courseId: number; base: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [entry, setEntry] = useState<'generate' | 'own'>('generate')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [topic, setTopic] = useState('')
  const [customTopic, setCustomTopic] = useState(false)
  const [level, setLevel] = useState('auto')
  const [theme, setTheme] = useState('auto')
  const [format, setFormat] = useState('auto')
  const [duration, setDuration] = useState(120)
  const [source, setSource] = useState('free')
  const [wordMode, setWordMode] = useState('auto')
  const [topicMode, setTopicMode] = useState('auto')
  const [wordIds, setWordIds] = useState<number[]>([])
  const [topicIds, setTopicIds] = useState<number[]>([])
  const [preparing, setPreparing] = useState(false)
  const [stage, setStage] = useState<ListeningStage | null>(null)
  const [error, setError] = useState('')
  const [durationCheck, setDurationCheck] = useState<DurationCheck | null>(null)
  const acceptedDuration = useRef(false)
  const draftSession = useRef<PracticeSession | null>(null)
  const run = useRef(0)
  const entering = useRef(false)
  const own = entry === 'own'
  const secondsFormat = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: 'unit',
    unit: 'second',
  })
  const minutesFormat = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: 'unit',
    unit: 'minute',
  })
  const invalidSource =
    source === 'notebook' &&
    ((wordMode === 'none' && topicMode === 'none') ||
      (wordMode === 'manual' && !wordIds.length) ||
      (topicMode === 'manual' && !topicIds.length))
  useEffect(
    () => () => {
      run.current++
    },
    [],
  )

  function returnToForm() {
    run.current++
    draftSession.current = null
    acceptedDuration.current = false
    setDurationCheck(null)
    setPreparing(false)
    setStage(null)
    setError('')
  }

  async function start() {
    if (stage) return
    if (!own && customTopic && !topic.trim()) {
      setError(t('listening.topicRequired'))
      return
    }
    const currentRun = ++run.current
    setPreparing(true)
    setStage(own || duration < 120 ? 'text' : 'passage')
    setError('')
    setDurationCheck(null)
    window.scrollTo({ top: 0 })
    try {
      const initial =
        draftSession.current ??
        (await practiceApi.create(courseId, {
          mode: 'listening',
          publish_when_ready: true,
          listening_title: own ? title.trim() : '',
          listening_options: own ? undefined : { duration_seconds: duration, theme, format },
          source: own ? 'free' : source,
          level: own ? 'auto' : level,
          topic: !own && customTopic ? topic : '',
          material: own ? text : '',
          word_selection: own ? 'none' : wordMode,
          topic_selection: own ? 'none' : topicMode,
          word_ids: own ? [] : wordIds,
          topic_ids: own ? [] : topicIds,
        }))
      if (run.current !== currentRun) return
      draftSession.current = initial
      const ready = await prepareListening(
        courseId,
        initial,
        (next) => {
          if (run.current === currentRun) setStage(next)
        },
        { isCurrent: () => run.current === currentRun, acceptDuration: acceptedDuration.current },
      )
      if (run.current !== currentRun) return
      if (ready.state.listening_questions_pending && ready.state.listening_duration_check) {
        setDurationCheck(ready.state.listening_duration_check)
        return
      }
      qc.setQueryData(practiceKey(courseId, ready.id, 'listening'), ready)
      void qc.invalidateQueries({ queryKey: ['practice-history', courseId] })
      entering.current = true
      navigate(`${base}/${ready.id}`, { state: { listeningFromSetup: true } })
    } catch (cause) {
      if (run.current === currentRun)
        setError(
          t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {
            defaultValue: t('studio.error'),
          }),
        )
    } finally {
      if (run.current === currentRun) setStage(null)
    }
  }

  return (
    <div className="reading-page listening-setup study-preparation" data-study-mode="listening">
      {preparing ? (
        <BackControl className="study-back" onClick={returnToForm}>
          {t('common.back')}
        </BackControl>
      ) : (
        <StudyBackControl to={base.slice(0, base.lastIndexOf('/'))} />
      )}
      <TransientNotice
        draft
        active={!!(title.trim() || text.trim() || topic.trim())}
        allowLeave={() => entering.current}
      />
      {preparing ? (
        <ListeningPreparation
          title={t('studio.modes.listening')}
          stage={stage}
          error={error}
          durationCheck={durationCheck}
          onRetry={() => void start()}
          onAccept={() => {
            acceptedDuration.current = true
            void start()
          }}
        />
      ) : (
        <div className="study-tabbed">
          <StudyPageHeading
            title={t('studio.modes.listening')}
            description={t('studio.directory.descriptions.listening')}
            icon="headphones"
            tabs={<TextSourceTabs value={entry} onChange={setEntry} controls="listening-setup" />}
          >
            <Link className="btn-secondary spread-action" to={`${base}/history`}>
              <NavigationIcon name="journal" />
              {t('listening.history')}
            </Link>
          </StudyPageHeading>
          <section className="reading-setup" id="listening-setup">
            <fieldset key={entry} className="content-appear">
              {own ? (
                <OwnPassageFields
                  title={title}
                  text={text}
                  label={t('listening.paste')}
                  onTitle={setTitle}
                  onText={setText}
                />
              ) : (
                <>
                  <TopicField
                    custom={customTopic}
                    onCustom={setCustomTopic}
                    value={topic}
                    onChange={setTopic}
                  />
                  <PassageSettings
                    level={{ value: level, onChange: setLevel }}
                    theme={{ value: theme, onChange: setTheme }}
                    format={{ value: format, onChange: setFormat }}
                  />
                  <LengthField
                    label={t('listening.duration')}
                    value={duration}
                    onChange={setDuration}
                    options={durations.map(({ seconds, label }) => ({
                      value: seconds,
                      name: t(`reading.options.${label}`),
                      amount:
                        seconds < 60
                          ? secondsFormat.format(seconds)
                          : minutesFormat.format(seconds / 60),
                    }))}
                  />
                  <ReadingNotebookSources
                    courseId={courseId}
                    source={source}
                    setSource={setSource}
                    wordMode={wordMode}
                    setWordMode={setWordMode}
                    topicMode={topicMode}
                    setTopicMode={setTopicMode}
                    wordIds={wordIds}
                    setWordIds={setWordIds}
                    topicIds={topicIds}
                    setTopicIds={setTopicIds}
                  />
                </>
              )}
            </fieldset>
            {error && <ErrorNotice>{error}</ErrorNotice>}
            <footer className="reading-setup-footer">
              <button
                type="button"
                className="btn-primary spread-action"
                disabled={own ? !text.trim() : invalidSource}
                onClick={() => void start()}
              >
                {t('listening.start')}
                <NavigationIcon name="forward" />
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}

export function ListeningSession({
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
  const [stage, setStage] = useState<ListeningStage | null>(null)
  const [error, setError] = useState('')
  const [durationCheck, setDurationCheck] = useState<DurationCheck | null>(null)
  const acceptedDuration = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  async function retry() {
    setStage(initial.has_audio ? 'questions' : initial.state.material ? 'audio' : 'text')
    setError('')
    setDurationCheck(null)
    try {
      const ready = await prepareListening(
        courseId,
        initial,
        (stage) => {
          if (mounted.current) setStage(stage)
        },
        { isCurrent: () => mounted.current, acceptDuration: acceptedDuration.current },
      )
      if (!mounted.current) return
      if (ready.state.listening_questions_pending && ready.state.listening_duration_check) {
        setDurationCheck(ready.state.listening_duration_check)
        return
      }
      qc.setQueryData(practiceKey(courseId, ready.id, 'listening'), ready)
      void qc.invalidateQueries({ queryKey: ['practice-history', courseId] })
    } catch (cause) {
      if (mounted.current)
        setError(
          t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {
            defaultValue: t('studio.error'),
          }),
        )
    } finally {
      if (mounted.current) setStage(null)
    }
  }
  if (
    initial.state.material &&
    !initial.state.listening_questions_pending &&
    (initial.has_audio || initial.status === 'completed')
  ) {
    return <ListeningStudy initial={initial} courseId={courseId} backUrl={backUrl} />
  }
  const title = initial.state.material?.title || initial.state.topic || t('studio.modes.listening')
  return (
    <div className="reading-page listening-setup study-preparation" data-study-mode="listening">
      <StudyBackControl to={backUrl} />
      {initial.status === 'completed' ? (
        <MessageBook
          art="history"
          even={false}
          level="h1"
          title={title}
          text={t('listening.noAudio')}
        />
      ) : (
        <ListeningPreparation
          title={title}
          stage={stage}
          error={error}
          durationCheck={durationCheck}
          onRetry={() => void retry()}
          onAccept={() => {
            acceptedDuration.current = true
            void retry()
          }}
        />
      )}
    </div>
  )
}
