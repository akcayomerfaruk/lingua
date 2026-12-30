import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { practiceApi, type PracticeSession } from '../api/practice'
import { BackControl } from '../components/BackControl'
import { ListeningPreparation } from '../components/ListeningPreparation'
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
import { ErrorNotice } from '../components/ErrorNotice'
import { useListeningPreparation } from '../hooks/useListeningPreparation'
import { useNotebookSources } from '../hooks/useNotebookSources'

const durations = [
  { seconds: 30, label: 'tiny' },
  { seconds: 60, label: 'short' },
  { seconds: 120, label: 'medium' },
  { seconds: 180, label: 'long' },
  { seconds: 300, label: 'extended' },
]

export function ListeningSetup({ courseId, base }: { courseId: number; base: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [entry, setEntry] = useState<'generate' | 'own'>('generate')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [topic, setTopic] = useState('')
  const [customTopic, setCustomTopic] = useState(false)
  const [level, setLevel] = useState('auto')
  const [theme, setTheme] = useState('auto')
  const [format, setFormat] = useState('auto')
  const [duration, setDuration] = useState(120)
  const sources = useNotebookSources()
  const [preparing, setPreparing] = useState(false)
  const [topicMissing, setTopicMissing] = useState(false)
  const entering = useRef(false)
  const preparation = useListeningPreparation(courseId, (ready) => {
    entering.current = true
    navigate(`${base}/${ready.id}`, { state: { listeningFromSetup: true } })
  })
  const own = entry === 'own'
  const secondsFormat = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: 'unit',
    unit: 'second',
  })
  const minutesFormat = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: 'unit',
    unit: 'minute',
  })
  function returnToForm() {
    preparation.cancel()
    setPreparing(false)
  }

  function start() {
    const missing = !own && customTopic && !topic.trim()
    setTopicMissing(missing)
    if (missing) return
    setPreparing(true)
    window.scrollTo({ top: 0 })
    void preparation.prepare(own || duration < 120 ? 'text' : 'passage', () =>
      practiceApi.create(courseId, {
        mode: 'listening',
        publish_when_ready: true,
        listening_title: own ? title.trim() : '',
        listening_options: own ? undefined : { duration_seconds: duration, theme, format },
        level: own ? 'auto' : level,
        topic: !own && customTopic ? topic : '',
        material: own ? text : '',
        ...(own
          ? {
              source: 'free',
              word_selection: 'none',
              topic_selection: 'none',
              word_ids: [],
              topic_ids: [],
            }
          : sources.request),
      }),
    )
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
          preparation={preparation}
          onStart={start}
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
                  <ReadingNotebookSources courseId={courseId} sources={sources} />
                </>
              )}
            </fieldset>
            {topicMissing && <ErrorNotice>{t('listening.topicRequired')}</ErrorNotice>}
            <footer className="reading-setup-footer">
              <button
                type="button"
                className="btn-primary spread-action"
                disabled={own ? !text.trim() : sources.incomplete}
                onClick={start}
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
  const preparation = useListeningPreparation(courseId)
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
          preparation={preparation}
          onStart={() =>
            void preparation.prepare(
              initial.has_audio ? 'questions' : initial.state.material ? 'audio' : 'text',
              () => initial,
            )
          }
        />
      )}
    </div>
  )
}
