import { useLayoutEffect, useRef, useState, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  learningPathApi,
  lessonErrorCode,
  type Lesson,
  type LessonAction,
  type LessonInput,
} from '../api/learningPath'
import { ApiError } from '../api/client'
import { SpeakButton } from './SpeakButton'
import { LessonExercise } from './LessonExercise'
import { LessonHint } from './LessonHint'
import { LessonOutcome } from './LessonOutcome'
import { LessonSteps } from './LessonSteps'
import { useWideScreen } from '../hooks/useWideScreen'
import { LessonLexicon } from './LessonLexicon'
import { LessonRecovery } from './LessonRecovery'
import { LessonStrip } from './LessonStrip'
import { NavigationIcon } from './NavigationIcon'
import { useCollection } from '../hooks/useCollection'
import { useConfirm } from '../hooks/useConfirm'
import { useLeaveBlocker } from '../hooks/useLeaveBlocker'
import { focusStudy } from '../lib/studyFocus'
import { lessonPart } from '../hooks/useLessonDraft'
import { useLessonReadingProgress } from '../hooks/useLessonReadingProgress'
import { lessonFocusPattern } from '../lib/lessonFocus'
import { hasLongWord } from '../lib/longWord'

export type LessonAct = (action: LessonAction, input?: LessonInput) => Promise<void>
type LessonRequest = {
  action: LessonAction | 'prepare'
  input: LessonInput
  requestId: string
  model?: string
}
type FailedAction = { code: string; request: LessonRequest }

export function NotebookLesson({
  initial,
  courseId,
  langCode,
  onClose,
}: {
  initial: Lesson
  courseId: number
  langCode: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const collection = useCollection(courseId, langCode)
  const blocker = useLeaveBlocker(collection.unsaved)
  const [lesson, setLesson] = useState(initial)
  const [busyAction, setBusyAction] = useState<LessonRequest['action'] | null>(null)
  const busyRef = useRef(false)
  const moveFocus = useRef(false)
  const article = useRef<HTMLElement>(null)
  const [failed, setFailed] = useState<FailedAction | null>(null)
  const { kind, stage, exercise, progress } = lesson
  const readingSurface = useRef<HTMLElement>(null)
  const readingProgress = useLessonReadingProgress(readingSurface, stage)
  const preparation = useQuery({
    queryKey: ['lesson-exercises', courseId, lesson.id, lesson.attempt_id],
    queryFn: async () => {
      const prepared = await learningPathApi.prepare(courseId, lesson)
      setLesson((current) =>
        !current.exercises_ready && current.attempt_id === prepared.attempt_id ? prepared : current,
      )
      return prepared
    },
    enabled: stage === 'learn' && !lesson.exercises_ready,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  useLayoutEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false
      focusStudy(
        article.current?.querySelector<HTMLElement>('[data-study-prompt]') ??
          article.current?.querySelector<HTMLElement>('h1') ??
          null,
      )
    }
  }, [lesson])
  async function act(action: LessonRequest['action'], input: LessonInput = {}) {
    const previous = failed?.request
    // The same answer sent once more keeps its id, so the server counts it once.
    const repeated =
      previous?.action === action && JSON.stringify(previous.input) === JSON.stringify(input)
    await runAction(repeated ? previous : { action, input, requestId: crypto.randomUUID() })
  }
  async function runAction(request: LessonRequest) {
    if (busyRef.current) return
    const { action, input, requestId, model } = request
    busyRef.current = true
    setBusyAction(action)
    setFailed(null)
    try {
      const next =
        action === 'prepare'
          ? await learningPathApi.prepare(courseId, lesson, model)
          : await learningPathApi.act(courseId, lesson, { action, input, requestId, model })
      moveFocus.current = action === 'next' || action === 'restart'
      setLesson(next)
      if (next.stage === 'done' && stage !== 'done' && collection.count) collection.show()
      if (!lesson.completed && (next.completed || next.stage === 'done')) {
        // The picker is unmounted while the lesson is open. Do not show its pre-completion page on return.
        qc.removeQueries({
          queryKey: ['learning-path', courseId, 'picker', kind],
          type: 'inactive',
        })
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['languages', courseId] }),
          qc.invalidateQueries({ queryKey: ['learning-path', courseId] }),
        ])
      }
    } catch (cause) {
      setFailed({ code: lessonErrorCode(cause), request })
      if (
        cause instanceof ApiError &&
        ['stale_session', 'lesson_refresh_required'].includes(cause.code ?? '')
      ) {
        try {
          setLesson(await learningPathApi.refresh(courseId, lesson))
        } catch {
          /* The draft stays available. */
        }
      }
    } finally {
      busyRef.current = false
      setBusyAction(null)
    }
  }
  async function restart() {
    if (
      await confirm({
        title: t('reliability.restart'),
        message: t('reliability.restartConfirm'),
        danger: true,
      })
    )
      await act('restart')
  }
  const busy = !!busyAction
  const practising = stage === 'arrange' || stage === 'write'
  const wide = useWideScreen()
  const preparationFailure = failed?.request.action === 'prepare' ? failed : null
  const preparationError =
    preparationFailure?.code ?? (preparation.error ? lessonErrorCode(preparation.error) : null)
  const limited = stage !== 'learn' && failed?.code === 'daily_ai_limit'
  const recovery = limited ? (
    <LessonStrip
      tone="failed"
      title={t('lessonNotebook.limitTitle')}
      text={t('lessonNotebook.limitText')}
    />
  ) : (
    failed &&
    failed.request.action !== 'prepare' && (
      <LessonRecovery
        code={failed.code}
        model={failed.request.model}
        onRetry={(model) => void runAction({ ...failed.request, model })}
      />
    )
  )
  const hint = exercise && (
    <LessonHint
      exercise={exercise}
      langCode={langCode}
      onOpen={(part) => void act('hint', { part })}
    />
  )
  function copySource(event: ClipboardEvent<HTMLElement>) {
    if ((event.target as Element).closest('textarea,input,[contenteditable]')) return
    const selection = window.getSelection()
    const source = article.current?.querySelector('[data-study-source]')
    if (!source || !selection || selection.rangeCount !== 1 || selection.isCollapsed) return
    const text = selection.toString()
    const clean = text.replace(/^[\r\n]+|[\r\n]+$/g, '')
    // Preserve native partial/multi-block copying; remove only the sentence's block separators.
    if (
      clean === text ||
      clean.trim() !== source.textContent?.trim() ||
      !selection.getRangeAt(0).intersectsNode(source)
    )
      return
    event.clipboardData.setData('text/plain', clean)
    event.preventDefault()
  }
  return (
    <article
      ref={article}
      className="open-book notebook-lesson"
      data-kind={kind}
      aria-busy={busy}
      onCopy={copySource}
    >
      <div className="book-side">
        <div className="book-fixed">
          <header className="lesson-header" data-compact={practising || undefined}>
            <p className="lesson-kind book-kicker">
              {t(kind === 'topic' ? 'studio.modes.topics' : 'studio.modes.words')}
              {lesson.level && <span className="lesson-level session-status">{lesson.level}</span>}
            </p>
            <h1
              className="session-title"
              tabIndex={-1}
              lang={langCode}
              dir="auto"
              data-long-word={hasLongWord(lesson.term) || undefined}
            >
              {lesson.term}
            </h1>
            {kind === 'word' && lesson.meaning && (
              <p className="lesson-identity">{lesson.meaning}</p>
            )}
            {collection.count > 0 && <div className="lesson-collected">{collection.button}</div>}
          </header>
          {practising && exercise ? (
            <section
              key={`prompt:${lessonPart(lesson)}`}
              data-study-prompt
              className="study-translation"
              tabIndex={-1}
              aria-label={t('studyFlow.translatePrompt')}
            >
              <span className="book-kicker">{t('studyFlow.translatePrompt')}</span>
              <p data-study-source className="study-exercise-prompt">
                {exercise.translation}
              </p>
              {wide && hint}
            </section>
          ) : (
            stage === 'learn' && <LessonTeaching lesson={lesson} langCode={langCode} />
          )}
          {practising && !lesson.completed && (
            <div className="book-actions">
              <button
                type="button"
                className="btn-ghost lesson-restart"
                disabled={busy}
                onClick={() => void restart()}
              >
                <NavigationIcon name="repeat" />
                {t('reliability.restart')}
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="book-page">
        <LessonSteps lesson={lesson} readingProgress={readingProgress} />
        {stage === 'learn' ? (
          <section ref={readingSurface} className="lesson-introduction">
            <LessonExamples lesson={lesson} langCode={langCode} />
          </section>
        ) : stage === 'done' ? (
          <section ref={readingSurface} className="lesson-summary">
            <h2>{t('studyFlow.completed')}</h2>
            <p>{t('lessonNotebook.finishedPractice')}</p>
            <LessonOutcome
              attempts={progress.recall_attempts}
              atOnce={progress.recall_correct}
              mistakes={progress.mistakes}
              hints={progress.hints_used}
              revealed={progress.answers_revealed}
            />
            <div className="book-actions">
              <button type="button" className="btn-primary" onClick={onClose}>
                {t(kind === 'topic' ? 'lessonNotebook.returnTopics' : 'lessonNotebook.returnWords')}
              </button>
            </div>
          </section>
        ) : (
          exercise && (
            <LessonExercise
              key={`exercise:${lessonPart(lesson)}`}
              courseId={courseId}
              lesson={lesson}
              langCode={langCode}
              busyAction={busyAction}
              act={act}
              hint={!wide && hint}
              collection={collection}
              notice={recovery}
              limited={limited}
              onEdit={() => {
                if (limited) setFailed(null)
              }}
              onLeave={onClose}
            />
          )
        )}
        <LessonLexicon
          key={lessonPart(lesson)}
          courseId={courseId}
          container={article}
          target={langCode}
          disabled={busy}
          collection={collection}
        />
        {collection.dialog(
          blocker.state === 'blocked'
            ? { stay: () => blocker.reset(), leave: () => blocker.proceed() }
            : undefined,
        )}
        {/* Stays at the bottom of the screen, so its messages belong inside it. */}
        {stage === 'learn' && (
          <div className="lesson-intro-bar book-actions">
            {lesson.exercises_ready ? (
              <>
                {recovery}
                <LessonStrip
                  tone="ready"
                  title={t('lessonNotebook.practiceReady')}
                  text={t('lessonNotebook.practiceReadyHint')}
                >
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => void act('next')}
                  >
                    {t(busy ? 'common.loading' : 'studyFlow.begin')}
                  </button>
                </LessonStrip>
              </>
            ) : preparationError && !busy ? (
              <LessonRecovery
                code={preparationError}
                title={t('lessonNotebook.practiceFailed')}
                model={preparationFailure?.request.model}
                onRetry={(model) =>
                  void runAction({
                    action: 'prepare',
                    input: {},
                    requestId: crypto.randomUUID(),
                    model,
                  })
                }
              />
            ) : (
              <LessonStrip
                tone="writing"
                title={t('lessonNotebook.practiceWriting')}
                text={t('lessonNotebook.practiceWritingHint')}
              />
            )}
          </div>
        )}
      </div>
    </article>
  )
}

/** The left page of the first step: how the word sounds and how it, or the topic, works. */
function LessonTeaching({ lesson, langCode }: { lesson: Lesson; langCode: string }) {
  const { t } = useTranslation()
  const { teaching } = lesson
  return (
    <>
      {lesson.kind === 'word' && (
        <section className="lesson-pronunciation" aria-label={t('detail.pronunciation')}>
          <div className="lesson-pronunciation-heading">
            <SpeakButton text={lesson.term} langCode={langCode} variant="lesson" />
            <div className="lesson-pronunciation-spelling">
              {lesson.phonetic && <span lang={langCode}>{lesson.phonetic}</span>}
              {lesson.phonetic_native && <span>{lesson.phonetic_native}</span>}
            </div>
          </div>
          {lesson.pronunciation_note && <p>{lesson.pronunciation_note}</p>}
        </section>
      )}
      <section className="lesson-teaching">
        <h2>{t('lessonNotebook.usage')}</h2>
        <p className="study-explanation">{teaching?.overview}</p>
        {!!teaching?.patterns.length && (
          <dl className="lesson-patterns">
            {teaching.patterns.map((pattern, index) => (
              <div key={index}>
                <dt lang={langCode}>{pattern.form}</dt>
                <dd>{pattern.explanation}</dd>
              </div>
            ))}
          </dl>
        )}
        {teaching?.usage_note && <p className="lesson-usage-note">{teaching.usage_note}</p>}
        {teaching?.common_mistake && (
          <aside className="lesson-caution">
            <h3>{t('lessonNotebook.watchFor')}</h3>
            <p>{teaching.common_mistake}</p>
          </aside>
        )}
      </section>
    </>
  )
}

function LessonExamples({ lesson, langCode }: { lesson: Lesson; langCode: string }) {
  const { t } = useTranslation()
  const [more, setMore] = useState(false)
  const examples = lesson.examples ?? []
  return (
    <>
      <section className="lesson-examples">
        <h2>{t('lessonNotebook.examples')}</h2>
        <div className="lesson-example-grid">
          {(more ? examples : examples.slice(0, 6)).map((example, index) => (
            <div className="context-example" key={index}>
              {example.collocation && (
                <span className="lesson-example-pattern" lang={langCode}>
                  {example.collocation}
                </span>
              )}
              <blockquote data-lesson-sentence lang={langCode} dir="auto">
                <LessonSentence
                  sentence={example.sentence}
                  term={lesson.kind === 'topic' ? '' : lesson.term}
                  partOfSpeech={lesson.part_of_speech ?? ''}
                  language={langCode}
                />
              </blockquote>
              <p>{example.translation}</p>
              <SpeakButton text={example.sentence} langCode={langCode} variant="lesson" />
            </div>
          ))}
        </div>
      </section>
      {examples.length > 6 && (
        <button className="btn-ghost" onClick={() => setMore(!more)}>
          {t(more ? 'studyFlow.fewerExamples' : 'studyFlow.moreExamples')}
        </button>
      )}
    </>
  )
}

function LessonSentence({
  sentence,
  term,
  partOfSpeech,
  language,
}: {
  sentence: string
  term: string
  partOfSpeech: string
  language: string
}) {
  const match = lessonFocusPattern(term, partOfSpeech, language)
  if (!match) return sentence
  return (
    <>
      {sentence.split(match).map((part, index) =>
        index % 2 ? (
          <mark className="lesson-focus-word" key={index}>
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  )
}
