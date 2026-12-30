import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { readingApi, readingQuery } from '../api/reading'
import { BackControl } from '../components/BackControl'
import { ErrorNotice } from '../components/ErrorNotice'
import { NavigationIcon } from '../components/NavigationIcon'
import { MessageBook } from '../components/NotebookMessage'
import { OwnPassageFields, PassageSettings } from '../components/PassageEntry'
import { Preparing } from '../components/Preparing'
import { ReadingLeaveDialog } from '../components/ReadingLeaveDialog'
import { ReadingNotebookSources } from '../components/ReadingNotebookSources'
import { ReadingSession } from '../components/ReadingSession'
import { LengthField, TopicField } from '../components/SetupFields'
import { StudyBackControl } from '../components/StudyBackControl'
import { StudyPageHeading } from '../components/StudyPageHeading'
import { TextSourceTabs } from '../components/StudyTabs'
import { useLeaveBlocker } from '../hooks/useLeaveBlocker'
import { useNotebookSources } from '../hooks/useNotebookSources'
import { readingErrorText } from '../lib/readingErrors'
import { scrollBehavior } from '../lib/scrollBehavior'
import '../reading.css'

const lengths = ['tiny', 'short', 'medium', 'long', 'extended']
type ReadingPreparation = {
  text?: { title: string; passage: string; level?: string }
  questionToken?: string
}

/** The form for a new text. It stays as it was filled in while the text it made is read. */
export function ReadingPage({ courseId }: { courseId: number }) {
  const { t } = useTranslation()
  const { courseSlug } = useParams()
  const studyUrl = `/languages/${courseSlug}/study`
  const qc = useQueryClient()
  const [entry, setEntry] = useState<'generate' | 'own'>('generate')
  const [own, setOwn] = useState('')
  const [ownTitle, setOwnTitle] = useState('')
  const [savedOwnDraft, setSavedOwnDraft] = useState({ text: '', title: '' })
  const [scenario, setScenario] = useState('')
  const [savedScenario, setSavedScenario] = useState('')
  const [level, setLevel] = useState('auto')
  const [length, setLength] = useState('medium')
  const [theme, setTheme] = useState('auto')
  const [format, setFormat] = useState('auto')
  const [customTopic, setCustomTopic] = useState(false)
  const sources = useNotebookSources()
  const [preparation, setPreparation] = useState<ReadingPreparation | null>(null)
  const [error, setError] = useState('')
  const [openedId, setOpenedId] = useState<string | null>(null)
  const opened = useQuery({
    ...readingQuery(courseId, openedId ?? ''),
    enabled: openedId !== null,
    // Just saved from here; the answers are written into it.
    staleTime: Infinity,
  })
  const hasDraft =
    (own.trim() ? own : '') !== savedOwnDraft.text ||
    ownTitle.trim() !== savedOwnDraft.title ||
    scenario.trim() !== savedScenario
  // Answers to an earlier request are ignored.
  const runId = useRef(crypto.randomUUID())
  const invalidateRequests = useCallback(() => {
    runId.current = crypto.randomUUID()
  }, [])
  useEffect(() => invalidateRequests, [courseId, invalidateRequests])

  function returnToSetup() {
    invalidateRequests()
    setOpenedId(null)
    setPreparation(null)
    setError('')
    window.scrollTo({ top: 0 })
  }

  async function start(pending: ReadingPreparation = {}) {
    const requestRun = runId.current
    setPreparation(pending)
    setError('')
    let text = pending.text
    let questionToken = pending.questionToken
    try {
      if (!text) {
        text =
          entry === 'own'
            ? { title: ownTitle.trim(), passage: own }
            : await readingApi.passage(courseId, {
                level,
                length,
                theme,
                format,
                ...sources.request,
                topic: customTopic ? scenario : '',
              })
        if (runId.current !== requestRun) return
        if (text.passage.trim().split(/\s+/u).length < 30) {
          setPreparation(null)
          setError(t('reading.tooShort'))
          return
        }
        setPreparation({ text })
      }
      if (!questionToken) {
        const response = await readingApi.questions(courseId, text.passage)
        if (runId.current !== requestRun) return
        questionToken = response.token
        setPreparation({ text, questionToken })
      }
      const saved = await readingApi.archive(courseId, requestRun, {
        ...text,
        source: entry,
        question_token: questionToken,
      })
      if (saved.run_id !== requestRun)
        throw new Error('Reading archive response did not match the request')
      qc.setQueryData(readingQuery(courseId, saved.run_id).queryKey, saved)
      void qc.invalidateQueries({ queryKey: ['reading-history', courseId] })
      if (runId.current !== requestRun) return
      setOpenedId(saved.run_id)
      setPreparation(null)
      if (entry === 'own') setSavedOwnDraft({ text: own, title: ownTitle.trim() })
      else if (customTopic) setSavedScenario(scenario.trim())
      window.scrollTo({ top: 0, behavior: scrollBehavior() })
    } catch (e) {
      if (runId.current !== requestRun) return
      if (questionToken && e instanceof ApiError && e.code === 'invalid_selection')
        setPreparation({ text })
      setError(questionToken ? t('reading.history.saveError') : readingErrorText(t, e))
    }
  }

  if (openedId && opened.data)
    return (
      <ReadingSession
        key={openedId}
        courseId={courseId}
        reading={opened.data}
        onBack={returnToSetup}
      />
    )
  const incomplete = entry === 'own' ? !own.trim() : sources.incomplete
  return (
    <div className="reading-page study-preparation" data-study-mode="reading">
      <DraftGuard active={hasDraft} />
      {preparation ? (
        <BackControl className="study-back" onClick={returnToSetup}>
          {t('common.back')}
        </BackControl>
      ) : (
        <StudyBackControl to={studyUrl} />
      )}
      {preparation ? (
        error ? (
          <MessageBook
            art="error"
            even={false}
            level="h1"
            role="alert"
            title={t('studio.modes.reading')}
            text={error}
          >
            <button type="button" className="btn-secondary" onClick={() => void start(preparation)}>
              {t('insights.retry')}
            </button>
          </MessageBook>
        ) : (
          <Preparing
            art="topics"
            title={t('studio.modes.reading')}
            text={t(
              preparation.questionToken
                ? 'reading.savingHistory'
                : preparation.text
                  ? 'reading.preparingQuestions'
                  : 'reading.preparing',
            )}
          />
        )
      ) : (
        <div className="study-tabbed">
          <StudyPageHeading
            title={t('studio.modes.reading')}
            description={t('studio.directory.descriptions.reading')}
            icon="reading"
            tabs={<TextSourceTabs value={entry} onChange={setEntry} controls="reading-setup" />}
          >
            <Link className="btn-secondary spread-action" to={`${studyUrl}/reading/history`}>
              <NavigationIcon name="journal" />
              {t('reading.history.title')}
            </Link>
          </StudyPageHeading>
          <section className="reading-setup" id="reading-setup">
            <fieldset key={entry} className="content-appear">
              {entry === 'own' ? (
                <OwnPassageFields
                  title={ownTitle}
                  text={own}
                  label={t('reading.paste')}
                  onTitle={setOwnTitle}
                  onText={setOwn}
                />
              ) : (
                <>
                  <TopicField
                    custom={customTopic}
                    onCustom={setCustomTopic}
                    value={scenario}
                    onChange={setScenario}
                  />
                  <PassageSettings
                    level={{ value: level, onChange: setLevel }}
                    theme={{ value: theme, onChange: setTheme }}
                    format={{ value: format, onChange: setFormat }}
                  />
                  <LengthField
                    label={t('reading.length')}
                    value={length}
                    onChange={setLength}
                    options={lengths.map((value) => ({
                      value,
                      name: t(`reading.options.${value}`),
                      amount: t(`reading.ranges.${value}`),
                    }))}
                  />
                  <ReadingNotebookSources courseId={courseId} sources={sources} />
                </>
              )}
            </fieldset>
            {error && <ErrorNotice>{error}</ErrorNotice>}
            <footer className="reading-setup-footer">
              <button
                className="btn-primary spread-action"
                disabled={incomplete}
                onClick={() => void start()}
              >
                {t('reading.start')}
                <NavigationIcon name="forward" />
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}

/** Apart from the page, because the text that is read asks questions of its own. */
function DraftGuard({ active }: { active: boolean }) {
  const blocker = useLeaveBlocker(active)
  if (blocker.state !== 'blocked') return null
  return <ReadingLeaveDialog onStay={() => blocker.reset()} onLeave={() => blocker.proceed()} />
}
