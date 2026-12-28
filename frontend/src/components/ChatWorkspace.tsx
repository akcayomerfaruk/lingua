import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { PracticeSession } from '../api/practice'
import { usePhone, useWideScreen } from '../hooks/useWideScreen'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { PracticeFinishDialog } from './PracticeFinishDialog'
import { ChatLexicon } from './ChatLexicon'
import {
  ConversationLog,
  ConversationReference,
  ConversationReview,
  ConversationTranscript,
} from './Conversation'
import { NavigationIcon } from './NavigationIcon'
import { PracticeBook, PracticeCarry, PracticeFoot, PracticeHead } from './PracticeBook'
import { ErrorNotice } from './ErrorNotice'

export function ChatWorkspace({
  initial,
  courseId,
}: {
  initial: PracticeSession
  courseId: number
}) {
  const { t } = useTranslation()
  const practice = usePracticeSession(initial, courseId)
  const { session, mounted, active, busy, running, error, setError, act, run } = practice
  const course = useCurrentCourse(),
    target = course?.target_language.code,
    native = course?.native_language.code
  const [text, setText] = useState(initial.state.draft),
    draft = useRef(initial.state.draft)
  const [pending, setPending] = useState<{
    text: string
    requestId: string
    failed: boolean
  } | null>(null)
  const pendingRef = useRef(false)
  const [draftError, setDraftError] = useState(false)
  const [hint, setHint] = useState('')
  const wide = useWideScreen()
  const phone = usePhone()
  const [finishOpen, setFinishOpen] = useState(false),
    [archive, setArchive] = useState(false)
  const [reviewing, setReviewing] = useState(
    initial.status !== 'active' && !!initial.state.feedback,
  )
  const messagesRef = useRef<HTMLDivElement>(null),
    editor = useRef<HTMLTextAreaElement>(null),
    review = useRef<HTMLHeadingElement>(null)
  const focusReview = useRef(false)
  const following = useRef(true),
    composing = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const state = session.state,
    feedback = state.feedback
  const hasUser = state.messages.some((m) => m.role === 'user')
  const analysisCurrent = !!feedback && !state.feedback_stale
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  useEffect(() => {
    if (focusReview.current && !busy && !finishOpen && review.current) {
      focusReview.current = false
      review.current.focus()
    }
  }, [busy, feedback, finishOpen, reviewing])
  function saveDraft(value: string) {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      void act('draft', { text: value })
        .then(() => setDraftError(false))
        .catch(() => setDraftError(true))
    }, 900)
  }
  function edit(value: string) {
    draft.current = value
    setText(value)
    saveDraft(value)
  }
  useEffect(() => {
    const node = editor.current
    if (node) {
      node.style.height = 'auto'
      node.style.height = `${Math.min(160, Math.max(48, node.scrollHeight))}px`
    }
  }, [text])
  const showMessage = useCallback((id: string) => {
    const node = document.getElementById(`chat-${id}`)
    node?.scrollIntoView({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    })
    node?.focus({ preventScroll: true })
  }, [])
  async function send(retry = false) {
    if (running.current || pendingRef.current || !active || (!retry && pending)) return
    const outgoing =
      retry && pending
        ? pending
        : { text: draft.current.trim(), requestId: crypto.randomUUID(), failed: false }
    if (!outgoing.text) return
    practice.forgetRequest('evaluate')
    if (timer.current) clearTimeout(timer.current)
    pendingRef.current = true
    setPending({ ...outgoing, failed: false })
    setError('')
    following.current = true
    if (!retry) {
      draft.current = ''
      setText('')
    }
    try {
      await act('message', { text: outgoing.text, request_id: outgoing.requestId })
      if (!mounted.current) return
      setPending(null)
      saveDraft(draft.current)
    } catch (cause) {
      if (mounted.current) setPending({ ...outgoing, failed: true })
      practice.fail(cause)
    } finally {
      pendingRef.current = false
    }
  }
  async function evaluate() {
    if (pendingRef.current || pending || !hasUser) return
    if (timer.current) clearTimeout(timer.current)
    await run('evaluate', async () => {
      await act('evaluate', { request_id: practice.requestId('evaluate') })
      practice.forgetRequest('evaluate')
      focusReview.current = true
      setReviewing(true)
      setFinishOpen(false)
    })
  }
  async function getHint() {
    if (pendingRef.current || pending) return
    await run('hint', async () => {
      await act('draft', { text: draft.current })
      const next = await act('hint')
      setHint(next.state.hint ?? '')
    })
  }
  async function finish() {
    if (pendingRef.current || pending) return
    if (timer.current) clearTimeout(timer.current)
    await run('finish', () => practice.finish(archive, { text: draft.current }))
  }
  async function carry(mode: 'writing' | 'speaking') {
    const material = state.messages.findLast((m) => m.role === 'user')?.text
    if (!material || running.current || pendingRef.current || !(await practice.confirmLeave()))
      return
    await run('carry', () =>
      practice.open({
        mode,
        source: 'free',
        level: state.level || 'auto',
        material,
        writing_format: null,
      }),
    )
  }
  const log = (
    <ConversationLog
      logRef={messagesRef}
      followingRef={following}
      version={`${state.messages.at(-1)?.id ?? state.messages.length}|${pending?.text}|${pending?.failed}`}
    >
      {!state.messages.length && !pending && (
        <div className="chat-empty">
          <span className="chat-person">
            <NavigationIcon name="chat" />
          </span>
          <h2>{t('chat.startTitle')}</h2>
          <p>{t('chat.startHint')}</p>
        </div>
      )}
      <ConversationTranscript messages={state.messages} target={target} native={native} />
      {pending && !state.messages.some((m) => m.client_id === pending.requestId) && (
        <article className="chat-message is-user is-pending">
          <div className="chat-bubble">
            <p lang={target} dir="auto">
              {pending.text}
            </p>
          </div>
          <small role="status">{t(pending.failed ? 'chat.failed' : 'chat.sending')}</small>
        </article>
      )}
      {pending && !pending.failed && (
        <p className="chat-typing" role="status">
          {t('chat.responding')}
        </p>
      )}
    </ConversationLog>
  )
  const analyzeButton = (
    <button
      className="btn-secondary"
      disabled={busy || !!pending || !hasUser}
      aria-label={busy ? undefined : t('chat.analyze')}
      onClick={() => void evaluate()}
    >
      {t(busy ? 'chat.analyzing' : phone ? 'chat.analyzeShort' : 'chat.analyze')}
    </button>
  )
  const hintNote = hint && (
    <aside className="book-hint studio-hint" role="status" lang={native}>
      <p>{hint}</p>
      <button className="btn-ghost" onClick={() => setHint('')}>
        {t('common.close')}
      </button>
    </aside>
  )
  const openFinish = () => {
    setFinishOpen(true)
    setError('')
  }
  return (
    <div className="chat-workspace">
      <StudyBackControl to={state.saved_to_history ? practice.historyUrl : practice.base} />
      {initial.id < 0 && (
        <TransientNotice active={active} allowLeave={() => practice.leaving.current} />
      )}
      <PracticeBook
        label={t(reviewing ? 'chat.reviewTitle' : 'studio.modes.chat')}
        className="chat-panel"
        head={
          <PracticeHead
            mode="chat"
            title={state.history_title || state.topic || t('studio.modes.chat')}
            level={state.level}
            active={active}
            words={state.words}
          />
        }
        side={
          <>
            <p className="chat-partner">
              <span className="chat-person">
                <NavigationIcon name="chat" />
              </span>
              {t('chat.partner')}
            </p>
            <ConversationReference
              title={t('chat.reference')}
              text={state.input_material}
              target={target}
            />
            {!active && (
              <ConversationReference
                title={t('chat.unsentDraft')}
                text={state.draft}
                target={target}
              />
            )}
            <p className="book-kicker">{t('chat.selectHint')}</p>
            {wide && hintNote}
          </>
        }
        sideActions={
          <>
            {active && (
              <button
                className="btn-secondary"
                disabled={busy || !!pending}
                aria-label={t('chat.finish')}
                onClick={openFinish}
              >
                {t(phone ? 'chat.finishShort' : 'chat.finish')}
              </button>
            )}
            {feedback && (
              <button className="btn-secondary" onClick={() => setReviewing(true)}>
                {t('studio.openReview')}
              </button>
            )}
            {!analysisCurrent && analyzeButton}
          </>
        }
        work={
          <>
            {log}
            {!wide && hintNote}
            {error && !finishOpen && <ErrorNotice>{error}</ErrorNotice>}
            {active && (
              <div className="chat-compose">
                {pending?.failed && (
                  <div className="chat-send-error">
                    <button
                      className="btn-secondary"
                      onClick={() => void send(true)}
                      disabled={busy}
                    >
                      {t('insights.retry')}
                    </button>
                    <button
                      className="btn-ghost"
                      onClick={() => {
                        draft.current = [pending.text, draft.current].filter(Boolean).join('\n')
                        setText(draft.current)
                        saveDraft(draft.current)
                        setPending(null)
                        setError('')
                        editor.current?.focus()
                      }}
                    >
                      {t('chat.editFailed')}
                    </button>
                  </div>
                )}
                <label className="sr-only" htmlFor="chat-composer">
                  {t('studio.yourMessage')}
                </label>
                <div className="chat-compose-row">
                  <button
                    type="button"
                    className="chat-hint"
                    aria-label={t('studio.hint')}
                    title={t('studio.hint')}
                    disabled={busy || !!pending}
                    onClick={() => void getHint()}
                  >
                    <NavigationIcon name="hint" />
                  </button>
                  <textarea
                    id="chat-composer"
                    ref={editor}
                    rows={1}
                    maxLength={15000}
                    value={text}
                    lang={target}
                    dir="auto"
                    placeholder={t('chat.placeholder')}
                    onChange={(e) => edit(e.target.value)}
                    onCompositionStart={() => {
                      composing.current = true
                    }}
                    onCompositionEnd={() => {
                      composing.current = false
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        !e.shiftKey &&
                        !composing.current &&
                        !e.nativeEvent.isComposing &&
                        e.keyCode !== 229
                      ) {
                        e.preventDefault()
                        void send()
                      }
                    }}
                  />
                  <button
                    className="btn-primary spread-action chat-send"
                    disabled={!text.trim() || !!pending || busy}
                    onClick={() => void send()}
                  >
                    <NavigationIcon name="forward" />
                    <span>{t('studio.send')}</span>
                  </button>
                </div>
                <div className="chat-compose-help">
                  <small>{t('chat.keyboardHint')}</small>
                  <small role="status">
                    {draftError ? t('chat.draftLocal') : t('chat.draftHint')}
                  </small>
                </div>
              </div>
            )}
          </>
        }
        reviewing={reviewing && !!feedback}
        text={log}
        review={
          <>
            <ConversationReview
              mode="chat"
              session={session}
              target={target}
              native={native}
              heading={review}
              onMessage={showMessage}
            />
            {error && !finishOpen && <ErrorNotice>{error}</ErrorNotice>}
            <div className="book-actions">
              <button className="btn-secondary" onClick={() => setReviewing(false)}>
                {t('studio.backTo.chat')}
              </button>
              {analyzeButton}
              {active && (
                <button className="btn-primary" disabled={busy || !!pending} onClick={openFinish}>
                  {t('chat.finish')}
                </button>
              )}
            </div>
          </>
        }
      />
      <PracticeFoot
        action={
          hasUser && (
            <PracticeCarry
              modes={['writing', 'speaking']}
              hint={t('chat.carryHint')}
              disabled={busy || !!pending}
              onCarry={(mode) => void carry(mode)}
            />
          )
        }
      >
        {active && (
          <p>
            {t('studio.selectedModel')} · {state.active_model ?? '—'} ·{' '}
            <Link to="/settings">{t('studio.settings')}</Link>
          </p>
        )}
      </PracticeFoot>
      {finishOpen && (
        <PracticeFinishDialog
          title={t('chat.finish')}
          archive={archive}
          onArchive={setArchive}
          busy={busy}
          error={error}
          finishLabel={analysisCurrent ? undefined : t('chat.skipReview')}
          onReview={hasUser && !analysisCurrent ? () => void evaluate() : undefined}
          reviewing={busy}
          onClose={() => setFinishOpen(false)}
          onFinish={() => void finish()}
        >
          <p>{t(analysisCurrent ? 'chat.reviewReady' : 'chat.finishHint')}</p>
          {text.trim() && <p>{t('chat.unsentHint')}</p>}
        </PracticeFinishDialog>
      )}
      <ChatLexicon
        courseId={courseId}
        sessionId={session.id}
        container={messagesRef}
        target={target}
      />
    </div>
  )
}
