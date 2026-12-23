import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { PracticeSession, ChatFeedback, ChatMessage } from '../api/practice'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { Modal } from './Modal'
import { ChatLexicon } from './ChatLexicon'
import '../chat.css'

export const ConversationTranscript = memo(function Transcript({
  messages,
  target,
  native,
  onEdit,
}: {
  messages: ChatMessage[]
  target?: string
  native?: string
  onEdit?: (id: string, text: string) => void
}) {
  const { t, i18n } = useTranslation()
  return messages.map((message, index) => {
    const id = message.id ?? `legacy-${index}`
    // Legacy feedback lived on the following assistant bubble.
    const notes = message.role === 'user' ? (message.notes ?? messages[index + 1]?.notes ?? []) : []
    return (
      <article
        key={id}
        id={`chat-${id}`}
        tabIndex={-1}
        aria-label={t(message.role === 'user' ? 'studio.you' : 'chat.partner')}
        className={`chat-message ${message.role === 'user' ? 'is-user' : 'is-partner'}`}
      >
        <div className="chat-bubble">
          <p
            data-message-id={message.local_status ? '' : id}
            data-message-revision={message.message_revision ?? 1}
            lang={target}
            dir="auto"
          >
            {message.text}
          </p>
          {message.created_at && (
            <time dateTime={message.created_at}>
              {new Intl.DateTimeFormat(i18n.language, {
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date(message.created_at))}
            </time>
          )}
        </div>
        {message.local_status && (
          <small role="status">{t(`speaking.records.${message.local_status}`)}</small>
        )}
        {message.transcript_status === 'partial' && message.local_status !== 'live' && (
          <small>{t('speaking.partial')}</small>
        )}
        {message.interrupted && <small>{t('speaking.interrupted')}</small>}
        {message.edited && (
          <details className="chat-language-note">
            <summary>{t('speaking.edited')}</summary>
            <p lang={target}>{message.original_text}</p>
          </details>
        )}
        {onEdit && message.role === 'user' && !message.local_status && (
          <button className="btn-ghost voice-edit" onClick={() => onEdit(id, message.text)}>
            {t('speaking.edit')}
          </button>
        )}
        {notes.length > 0 && (
          <details className="chat-language-note" lang={native}>
            <summary>{t('chat.languageNote', { count: notes.length })}</summary>
            {notes.map((note, i) => (
              <div key={i}>
                <blockquote lang={target} dir="auto">
                  {note.quote}
                </blockquote>
                <p>{note.explanation}</p>
                {note.suggestion && (
                  <p lang={target} dir="auto">
                    {note.suggestion}
                  </p>
                )}
              </div>
            ))}
          </details>
        )}
        {message.role === 'assistant' && message.correction && (
          <details className="chat-language-note">
            <summary>{t('studio.correction')}</summary>
            <p lang={native}>{message.correction}</p>
          </details>
        )}
      </article>
    )
  })
})

export function ConversationHeading({
  title,
  level,
  active,
}: {
  title: string
  level?: string | null
  active: boolean
}) {
  const { t } = useTranslation()
  return (
    <header className="chat-heading">
      <h1 className="session-title" dir="auto">
        {title}
      </h1>
      <div className="chat-session-meta">
        {level && <span className="session-status notebook-entry-chip">{level}</span>}
        <span className="session-status" data-active={active}>
          {t(active ? 'studio.active' : 'studio.completed')}
        </span>
      </div>
    </header>
  )
}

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
  const [finishOpen, setFinishOpen] = useState(false),
    [archive, setArchive] = useState(false)
  const [newMessages, setNewMessages] = useState(false)
  const messagesRef = useRef<HTMLDivElement>(null),
    editor = useRef<HTMLTextAreaElement>(null),
    review = useRef<HTMLHeadingElement>(null)
  const focusReview = useRef(false)
  const following = useRef(true),
    composing = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const state = session.state,
    feedback = state.feedback as ChatFeedback | undefined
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
  }, [busy, feedback, finishOpen])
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
  const lastId = state.messages.at(-1)?.id ?? state.messages.length
  useEffect(() => {
    const node = messagesRef.current
    if (!node) return
    if (following.current) {
      node.scrollTop = node.scrollHeight
      setNewMessages(false)
    } else setNewMessages(true)
  }, [lastId, pending?.text, pending?.failed])
  function bottom() {
    following.current = true
    setNewMessages(false)
    if (messagesRef.current) messagesRef.current.scrollTop = messagesRef.current.scrollHeight
  }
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
  return (
    <div className="chat-workspace">
      <StudyBackControl to={state.saved_to_history ? practice.historyUrl : practice.base} />
      <ConversationHeading
        title={state.history_title || state.topic || t('studio.modes.chat')}
        level={state.level}
        active={active}
      />
      {initial.id < 0 && (
        <TransientNotice active={active} allowLeave={() => practice.leaving.current} />
      )}
      {state.input_material && (
        <details className="chat-reference">
          <summary>{t('chat.reference')}</summary>
          <p lang={target} dir="auto">
            {state.input_material}
          </p>
        </details>
      )}
      {!active && state.draft.trim() && (
        <details className="chat-reference">
          <summary>{t('chat.unsentDraft')}</summary>
          <p lang={target} dir="auto">
            {state.draft}
          </p>
        </details>
      )}
      <section className="chat-panel" aria-label={t('studio.modes.chat')}>
        <div className="chat-panel-heading">
          <span>{t('chat.partner')}</span>
          <small>{t('chat.selectHint')}</small>
        </div>
        <div className="chat-transcript-region">
          <div
            ref={messagesRef}
            className="chat-transcript"
            role="log"
            aria-label={t('studio.transcript')}
            aria-relevant="additions"
            tabIndex={0}
            onScroll={(event) => {
              const el = event.currentTarget
              following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
              if (following.current) setNewMessages(false)
            }}
          >
            {!state.messages.length && (
              <div className="chat-empty">
                <h2>{t('chat.startTitle')}</h2>
                <p>{t('chat.startHint')}</p>
                {state.words.length > 0 && (
                  <p lang={target} dir="auto">
                    {state.words.join(' · ')}
                  </p>
                )}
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
          </div>
          {newMessages && (
            <button className="chat-new btn-secondary spread-action" onClick={bottom}>
              {t('chat.newMessages')}
            </button>
          )}
        </div>
        {active && (
          <div className="chat-compose">
            {error && !finishOpen && (
              <p role="alert" className="reading-error">
                {error}
              </p>
            )}
            {pending?.failed && (
              <div className="chat-send-error">
                <button className="btn-secondary" onClick={() => void send(true)} disabled={busy}>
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
                {t('studio.send')}
              </button>
            </div>
            <div className="chat-compose-help">
              <small>{t('chat.keyboardHint')}</small>
              <small role="status">{draftError ? t('chat.draftLocal') : t('chat.draftHint')}</small>
            </div>
          </div>
        )}
      </section>
      <div className="chat-actions">
        {active && (
          <button className="btn-ghost" disabled={busy || !!pending} onClick={() => void getHint()}>
            {t('studio.hint')}
          </button>
        )}
        <button
          className="btn-secondary"
          disabled={busy || !!pending || !hasUser}
          onClick={() => void evaluate()}
        >
          {t(busy ? 'chat.analyzing' : 'chat.analyze')}
        </button>
        {active && (
          <button
            className="btn-primary"
            disabled={busy || !!pending}
            onClick={() => {
              setFinishOpen(true)
              setError('')
            }}
          >
            {t('chat.finish')}
          </button>
        )}
      </div>
      {!active && error && <p role="alert">{error}</p>}
      {hint && (
        <aside className="studio-hint" lang={native}>
          <button className="btn-ghost" onClick={() => setHint('')}>
            {t('common.close')}
          </button>
          <p>{hint}</p>
        </aside>
      )}
      {feedback && (
        <section className="chat-review" lang={native} aria-labelledby="chat-review-title">
          <h2 id="chat-review-title" ref={review} tabIndex={-1}>
            {t('chat.reviewTitle')}
          </h2>
          {!analysisCurrent && (
            <p role="status" className="chat-stale">
              {t('chat.stale')}
            </p>
          )}
          {feedback.limited_sample && <p>{t('chat.limitedSample')}</p>}
          <p>{feedback.summary}</p>
          <div className="chat-review-columns">
            <div>
              <h3>{t('studio.strengths')}</h3>
              <ul>
                {feedback.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3>{t('studio.improvements')}</h3>
              <ul>
                {feedback.improvements.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
          {feedback.evidence?.map((e, i) => (
            <div className="chat-review-evidence" key={i}>
              <small>{t(`chat.${e.kind}`)}</small>
              <button className="btn-ghost" onClick={() => showMessage(e.message_id)}>
                {t('chat.showMessage')}
              </button>
              <blockquote lang={target} dir="auto">
                {e.quote}
              </blockquote>
              {e.suggestion && (
                <p lang={target} dir="auto">
                  {e.suggestion}
                </p>
              )}
              <p>{e.explanation}</p>
            </div>
          ))}
          {feedback.next_step && (
            <p>
              <strong>{t('chat.nextStep')}</strong> {feedback.next_step}
            </p>
          )}
          <small>{t('chat.analysisHint')}</small>
          {state.versions.length > 1 && (
            <details className="chat-previous">
              <summary>
                {t('studio.versions')} ({state.versions.length - 1})
              </summary>
              {state.versions.slice(0, -1).map((version, i) => (
                <div key={i}>
                  <p>{version.feedback.summary}</p>
                  <ul>
                    {version.feedback.improvements.map((item, j) => (
                      <li key={j}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </details>
          )}
        </section>
      )}
      {hasUser && (
        <details className="chat-reference">
          <summary>{t('studio.continueWith')}</summary>
          <p>{t('chat.carryHint')}</p>
          <div className="chat-actions">
            {(['writing', 'speaking'] as const).map((mode) => (
              <button
                key={mode}
                className="btn-secondary"
                disabled={busy || !!pending}
                onClick={() => void carry(mode)}
              >
                {t(`studio.modes.${mode}`)}
              </button>
            ))}
          </div>
        </details>
      )}
      {active && (
        <p className="chat-model">
          {t('studio.selectedModel')} · {state.active_model ?? '—'} ·{' '}
          <Link to="/settings">{t('studio.settings')}</Link>
        </p>
      )}
      {finishOpen && (
        <Modal
          title={t('chat.finish')}
          onClose={() => setFinishOpen(false)}
          busy={busy}
          className="reading-dialog"
        >
          <p>{t(analysisCurrent ? 'chat.reviewReady' : 'chat.finishHint')}</p>
          {text.trim() && <p>{t('chat.unsentHint')}</p>}
          <label className="reading-archive-option">
            <input
              type="checkbox"
              checked={archive}
              disabled={busy}
              onChange={(e) => setArchive(e.target.checked)}
            />
            <span>
              <strong>{t('reading.history.keep')}</strong>
              <small>{t('practiceArchive.keepHint')}</small>
            </span>
          </label>
          {error && (
            <p role="alert" className="reading-error">
              {error}
            </p>
          )}
          <div className="reading-exit-actions">
            <button
              className={analysisCurrent ? 'btn-primary' : 'btn-secondary'}
              disabled={busy}
              onClick={() => void finish()}
            >
              {t(analysisCurrent ? 'reading.history.finishAction' : 'chat.skipReview')}
            </button>
            {hasUser && !analysisCurrent && (
              <button className="btn-primary" disabled={busy} onClick={() => void evaluate()}>
                {t(busy ? 'chat.analyzing' : 'chat.reviewBeforeFinish')}
              </button>
            )}
          </div>
        </Modal>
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
