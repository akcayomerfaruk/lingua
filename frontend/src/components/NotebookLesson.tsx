import { useLayoutEffect, useRef, useState, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { learningPathApi, lessonErrorCode, type ContextLesson } from '../api/learningPath'
import { ApiError } from '../api/client'
import { SpeakButton } from './SpeakButton'
import { LessonExercise } from './LessonExercise'
import { LessonHint } from './LessonHint'
import { LessonOutcome } from './LessonOutcome'
import { useWideScreen } from '../hooks/useWideScreen'
import { LessonLexicon } from './LessonLexicon'
import { LessonRecovery } from './LessonRecovery'
import { NavigationIcon } from './NavigationIcon'
import { useConfirm } from '../hooks/useConfirm'
import { focusStudy } from '../lib/studyFocus'
import { lessonQuestion } from '../hooks/useLessonDraft'
import { useLessonReadingProgress } from '../hooks/useLessonReadingProgress'
import { lessonFocusPattern } from '../lib/lessonFocus'
import { hasLongWord } from '../lib/longWord'

export type LessonAct = (
  action: string,
  answer?: string,
  order?: number[],
  part?: number,
) => Promise<void>
type LessonRequest = {
  action: string
  answer: string
  order: number[]
  part?: number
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
  initial: ContextLesson
  courseId: number
  langCode: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [lesson, setLesson] = useState(initial)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const busyRef = useRef(false)
  const moveFocus = useRef(false)
  const article = useRef<HTMLElement>(null)
  const [failed, setFailed] = useState<FailedAction | null>(null)
  const preparationRequest = useRef<{ revision: number; requestId: string } | null>(null)
  const { content, stage, exercise } = lesson
  const readingSurface = useRef<HTMLElement>(null)
  const readingProgress = useLessonReadingProgress(readingSurface, stage)
  const preparation = useQuery({
    queryKey: ['lesson-exercises', courseId, lesson.id, lesson.attempt_id],
    queryFn: async () => {
      const requestId = getPreparationId(lesson)
      const prepared = await learningPathApi.action(courseId, lesson, 'prepare', '', [], {
        requestId,
      })
      setLesson((current) =>
        current.practice_pending && current.attempt_id === prepared.attempt_id ? prepared : current,
      )
      return prepared
    },
    enabled: stage === 0 && !!lesson.practice_pending,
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
  function getPreparationId(current: ContextLesson) {
    if (preparationRequest.current?.revision !== current.revision) {
      preparationRequest.current = { revision: current.revision, requestId: crypto.randomUUID() }
    }
    return preparationRequest.current.requestId
  }
  async function act(action: string, answer = '', order: number[] = [], part?: number) {
    const previous = failed?.request
    if (
      previous?.action === action &&
      previous.answer === answer &&
      previous.part === part &&
      previous.order.length === order.length &&
      previous.order.every((index, position) => index === order[position])
    ) {
      await runAction(previous)
      return
    }
    await runAction({ action, answer, order, part, requestId: crypto.randomUUID() })
  }
  async function runAction(request: LessonRequest) {
    if (busyRef.current) return
    const { action, answer, order, part, requestId, model } = request
    busyRef.current = true
    setBusyAction(action)
    setFailed(null)
    try {
      const next = await learningPathApi.action(courseId, lesson, action, answer, order, {
        requestId,
        model,
        part,
      })
      moveFocus.current = ['next', 'replace', 'restart', 'review'].includes(action)
      setLesson(next)
      if (!lesson.completed && (next.completed || next.stage === 3)) {
        // The picker is unmounted while the lesson is open. Do not show its pre-completion page on return.
        qc.removeQueries({
          queryKey: [
            'learning-path',
            courseId,
            'picker',
            content.kind === 'topic' ? 'topic' : 'word',
          ],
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
          setLesson(await learningPathApi.reopen(courseId, lesson))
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
  const practising = stage === 1 || stage === 2
  const wide = useWideScreen()
  const canSwitch = import.meta.env.DEV && lesson.development_stage_switch
  const preparationFailure = failed?.request.action === 'prepare' ? failed : null
  const preparationError =
    preparationFailure?.code ?? (preparation.error ? lessonErrorCode(preparation.error) : null)
  const recovery = failed && failed.request.action !== 'prepare' && (
    <LessonRecovery
      code={failed.code}
      model={failed.request.model}
      onRetry={(model) => void runAction({ ...failed.request, model })}
    />
  )
  const hint = exercise && (
    <LessonHint
      exercise={exercise}
      langCode={langCode}
      onOpen={(part) => void act('help', '', [], part)}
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
      data-kind={content.kind}
      aria-busy={busy}
      onCopy={copySource}
    >
      <div className="book-side">
        <div className="book-fixed">
          <header className="lesson-header" data-compact={practising || undefined}>
            <p className="lesson-kind book-kicker">
              {t(content.kind === 'topic' ? 'studio.modes.topics' : 'studio.modes.words')}
              {content.level && (
                <span className="lesson-level session-status">{content.level}</span>
              )}
            </p>
            <h1
              className="session-title"
              tabIndex={-1}
              lang={langCode}
              dir="auto"
              data-long-word={hasLongWord(content.term) || undefined}
            >
              {content.term}
            </h1>
            {content.kind !== 'topic' && content.meaning && (
              <p className="lesson-identity">{content.meaning}</p>
            )}
          </header>
          {practising && exercise ? (
            <section
              key={`prompt:${lesson.attempt_id}:${lessonQuestion(lesson)}`}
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
            stage === 0 && <LessonTeaching lesson={lesson} langCode={langCode} />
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
        <ol className="study-progress" aria-label={t('lessonNotebook.steps')}>
          {[0, 1, 2, 3].map((value) => {
            const current = stage === 4 ? 2 : stage
            const fraction =
              value === 0
                ? current > 0
                  ? 1
                  : readingProgress
                : value === 3
                  ? stage === 3
                    ? readingProgress
                    : 0
                  : Math.min(1, Math.max(0, (lesson.progress?.[value - 1] ?? 0) / 5))
            const done =
              value < current ||
              ((value === 1 || value === 2) && fraction === 1) ||
              (value === 3 && fraction === 1)
            const label = t(
              value === 0
                ? 'lessonNotebook.discover'
                : value === 1
                  ? 'studyFlow.arrange'
                  : value === 2
                    ? 'studyFlow.write'
                    : 'lessonNotebook.completedStep',
            )
            return (
              <li
                key={value}
                className={`lesson-step ${current === value ? 'is-current' : ''} ${done ? 'is-done' : ''}`}
                aria-current={current === value ? 'step' : undefined}
              >
                <span className="lesson-step-marker" aria-hidden="true">
                  <svg className="lesson-step-ring" viewBox="0 0 32 32" fill="none">
                    <circle className="lesson-step-track" cx="16" cy="16" r="13.5" />
                    <circle
                      className="lesson-step-fill"
                      cx="16"
                      cy="16"
                      r="13.5"
                      pathLength="100"
                      strokeDasharray="100"
                      strokeDashoffset={100 - fraction * 100}
                      opacity={fraction > 0 ? 1 : 0}
                    />
                  </svg>
                  {done ? (
                    <svg className="lesson-step-check" viewBox="0 0 20 20" fill="none">
                      <path
                        d="m4 10 4 4 8-8"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <span className="lesson-step-number">{value + 1}</span>
                  )}
                </span>
                <div className="lesson-step-copy">
                  {canSwitch && (value === 1 || value === 2) && stage < 3 && !lesson.completed ? (
                    <button
                      type="button"
                      disabled={busy || stage === value}
                      onClick={() => void act(value === 1 ? 'dev_arrange' : 'dev_write')}
                    >
                      {label}
                    </button>
                  ) : (
                    <span>{label}</span>
                  )}
                  {(value === 1 || value === 2) && (
                    <small
                      aria-label={t('lessonNotebook.completedCount', {
                        count: lesson.progress?.[value - 1] ?? 0,
                      })}
                    >
                      {lesson.progress?.[value - 1] ?? 0}/5
                    </small>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
        {stage === 0 ? (
          <section ref={readingSurface} className="lesson-introduction">
            <LessonExamples lesson={lesson} langCode={langCode} />
          </section>
        ) : stage === 4 ? (
          <section className="lesson-summary">
            <div className="book-actions">
              <button className="btn-primary" disabled={busy} onClick={() => void act('next')}>
                {t('studyFlow.finishStage')}
              </button>
            </div>
          </section>
        ) : stage === 3 ? (
          <section ref={readingSurface} className="lesson-summary">
            <h2>{t('studyFlow.completed')}</h2>
            <p>{t('lessonNotebook.finishedPractice')}</p>
            <LessonOutcome
              attempts={lesson.recall_attempts}
              atOnce={lesson.recall_correct}
              mistakes={lesson.mistakes}
              hints={lesson.hints_used}
              revealed={lesson.answers_revealed}
            />
            <div className="book-actions">
              <button type="button" className="btn-primary" onClick={onClose}>
                {t(
                  content.kind === 'topic'
                    ? 'lessonNotebook.returnTopics'
                    : 'lessonNotebook.returnWords',
                )}
              </button>
            </div>
          </section>
        ) : (
          exercise && (
            <LessonExercise
              key={`exercise:${lesson.attempt_id}:${lessonQuestion(lesson)}`}
              courseId={courseId}
              lesson={lesson}
              langCode={langCode}
              busyAction={busyAction}
              act={act}
              hint={!wide && hint}
            />
          )
        )}
        {stage !== 0 && recovery}
        <LessonLexicon
          key={`${lesson.attempt_id}:${lessonQuestion(lesson)}`}
          courseId={courseId}
          container={article}
          target={langCode}
          disabled={busy}
        />
        {/* Stays at the bottom of the screen, so its messages belong inside it. */}
        {stage === 0 && (
          <div className="lesson-intro-bar book-actions">
            {lesson.practice_pending ? (
              preparationError && !busy ? (
                <LessonRecovery
                  code={preparationError}
                  model={preparationFailure?.request.model}
                  onRetry={(model) =>
                    void runAction({
                      action: 'prepare',
                      answer: '',
                      order: [],
                      requestId: getPreparationId(lesson),
                      model,
                    })
                  }
                />
              ) : (
                <p className="lesson-practice-preparation" role="status">
                  {t('lessonNotebook.practicePreparing')}
                </p>
              )
            ) : (
              recovery
            )}
            <button
              type="button"
              className="btn-primary"
              disabled={busy || lesson.practice_pending}
              onClick={() => void act('next')}
            >
              {t(busy ? 'common.loading' : 'studyFlow.begin')}
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

/** The left page of the first step: how the word sounds and how it, or the topic, works. */
function LessonTeaching({ lesson, langCode }: { lesson: ContextLesson; langCode: string }) {
  const { t } = useTranslation()
  const { content } = lesson
  const teaching = content.teaching
  return (
    <>
      {content.kind !== 'topic' && (
        <section className="lesson-pronunciation" aria-label={t('detail.pronunciation')}>
          <div className="lesson-pronunciation-heading">
            <SpeakButton text={content.term} langCode={langCode} variant="lesson" />
            <div className="lesson-pronunciation-spelling">
              {content.phonetic && <span lang={langCode}>{content.phonetic}</span>}
              {content.phonetic_native && <span>{content.phonetic_native}</span>}
            </div>
          </div>
          {content.pronunciation_note && <p>{content.pronunciation_note}</p>}
        </section>
      )}
      <section className="lesson-teaching">
        <h2>{t('lessonNotebook.usage')}</h2>
        <p className="study-explanation">{teaching?.overview || content.note}</p>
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

function LessonExamples({ lesson, langCode }: { lesson: ContextLesson; langCode: string }) {
  const { t } = useTranslation()
  const [more, setMore] = useState(false)
  const { content } = lesson
  const examples = content.examples ?? []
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
                  term={content.kind === 'topic' ? '' : content.term}
                  partOfSpeech={content.part_of_speech}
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
