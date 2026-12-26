import { memo, useEffect, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { ChatFeedback, ChatMessage, PracticeSession } from '../api/practice'
import '../chat.css'
import { ReviewChange, ReviewHighlights, ReviewMore } from './ReviewNotes'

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

/** The messages; it follows the newest one until the reader scrolls back. */
export function ConversationLog({
  logRef,
  followingRef,
  version,
  children,
}: {
  logRef: RefObject<HTMLDivElement | null>
  followingRef: RefObject<boolean>
  /** Changes with every new or growing message. */
  version: unknown
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [newMessages, setNewMessages] = useState(false)
  useEffect(() => {
    const log = logRef.current
    if (!log) return
    if (followingRef.current) {
      log.scrollTop = log.scrollHeight
      setNewMessages(false)
    } else setNewMessages(true)
  }, [version, logRef, followingRef])
  return (
    <div className="chat-transcript-region">
      <div
        ref={logRef}
        className="chat-transcript"
        role="log"
        aria-label={t('listening.transcript')}
        aria-relevant="additions"
        tabIndex={0}
        onScroll={(event) => {
          const log = event.currentTarget
          followingRef.current = log.scrollHeight - log.scrollTop - log.clientHeight < 60
          if (followingRef.current) setNewMessages(false)
        }}
      >
        {children}
      </div>
      {newMessages && (
        <button
          className="chat-new btn-secondary"
          onClick={() => {
            followingRef.current = true
            setNewMessages(false)
            if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
          }}
        >
          {t('chat.newMessages')}
        </button>
      )}
    </div>
  )
}

/** What a chat or conversation is about, when it came with a text or left an unsent draft. */
export function ConversationReference({
  title,
  text,
  target,
}: {
  title: string
  text?: string | null
  target?: string
}) {
  if (!text?.trim()) return null
  return (
    <details className="chat-reference">
      <summary>{title}</summary>
      <p lang={target} dir="auto">
        {text}
      </p>
    </details>
  )
}

export function ConversationReview({
  mode,
  session,
  target,
  native,
  heading,
  onMessage,
}: {
  mode: 'chat' | 'speaking'
  session: PracticeSession
  target?: string
  native?: string
  heading: RefObject<HTMLHeadingElement | null>
  onMessage: (id: string) => void
}) {
  const { t } = useTranslation()
  const feedback = session.state.feedback as ChatFeedback | undefined
  if (!feedback) return null
  const titleId = mode === 'chat' ? 'chat-review-title' : 'voice-review-title'
  const previous = session.state.versions.slice(0, -1)
  return (
    <section className="chat-review" lang={native} aria-labelledby={titleId}>
      <h2 id={titleId} ref={heading} tabIndex={-1}>
        {t(`${mode}.reviewTitle`)}
      </h2>
      {session.state.feedback_stale && (
        <p role="status" className="chat-stale review-stale">
          {t('chat.stale')}
        </p>
      )}
      {feedback.limited_sample && <p>{t('chat.limitedSample')}</p>}
      <p>{feedback.summary}</p>
      <ReviewHighlights
        good={feedback.strengths[0]}
        next={feedback.next_step || feedback.improvements[0]}
      />
      {!!feedback.evidence?.length && (
        <div className="review-corrections">
          {feedback.evidence.map((item, index) => (
            <article key={index}>
              <ReviewChange quote={item.quote} suggestion={item.suggestion} lang={target} />
              <p>{item.explanation}</p>
              <small>{t(`chat.${item.kind}`)}</small>
              <button className="btn-ghost" onClick={() => onMessage(item.message_id)}>
                {t('chat.showMessage')}
              </button>
            </article>
          ))}
        </div>
      )}
      <ReviewMore
        strengths={feedback.strengths.slice(1)}
        improvements={feedback.next_step ? feedback.improvements : feedback.improvements.slice(1)}
      />
      {previous.length > 0 && (
        <details className="chat-previous">
          <summary>
            {t('studio.versions')} ({previous.length})
          </summary>
          <ol className="timeline">
            {previous.map((version, index) => (
              <li key={index}>
                <p>{version.feedback.summary}</p>
                <ul>
                  {version.feedback.improvements.map((item, note) => (
                    <li key={note}>{item}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </details>
      )}
      <small>
        {mode === 'speaking' && `${t('speaking.textOnly')} `}
        {t('chat.analysisHint')}
      </small>
    </section>
  )
}
