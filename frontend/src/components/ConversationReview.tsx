import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { ChatFeedback, PracticeSession } from '../api/practice'

export function ConversationReview({
  session,
  target,
  native,
  heading,
  onMessage,
}: {
  session: PracticeSession
  target?: string
  native?: string
  heading: RefObject<HTMLHeadingElement | null>
  onMessage: (id: string) => void
}) {
  const { t } = useTranslation(),
    feedback = session.state.feedback as ChatFeedback | undefined
  if (!feedback) return null
  return (
    <section className="chat-review" lang={native} aria-labelledby="voice-review-title">
      <h2 id="voice-review-title" ref={heading} tabIndex={-1}>
        {t('speaking.reviewTitle')}
      </h2>
      {session.state.feedback_stale && (
        <p className="chat-stale" role="status">
          {t('chat.stale')}
        </p>
      )}
      <p>{t('speaking.textOnly')}</p>
      {feedback.limited_sample && <p>{t('chat.limitedSample')}</p>}
      <p>{feedback.summary}</p>
      <div className="chat-review-columns">
        <div>
          <h3>{t('studio.strengths')}</h3>
          <ul>
            {feedback.strengths.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>{t('studio.improvements')}</h3>
          <ul>
            {feedback.improvements.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
        </div>
      </div>
      {feedback.evidence?.map((item, i) => (
        <div className="chat-review-evidence" key={i}>
          <small>{t(`chat.${item.kind}`)}</small>
          <button className="btn-ghost" onClick={() => onMessage(item.message_id)}>
            {t('chat.showMessage')}
          </button>
          <blockquote lang={target} dir="auto">
            {item.quote}
          </blockquote>
          {item.suggestion && (
            <p lang={target} dir="auto">
              {item.suggestion}
            </p>
          )}
          <p>{item.explanation}</p>
        </div>
      ))}
      {feedback.next_step && (
        <p>
          <strong>{t('chat.nextStep')}</strong> {feedback.next_step}
        </p>
      )}
      <small>{t('chat.analysisHint')}</small>
      {session.state.versions.length > 1 && (
        <details className="chat-previous">
          <summary>
            {t('studio.versions')} ({session.state.versions.length - 1})
          </summary>
          {session.state.versions.slice(0, -1).map((v, i) => (
            <div key={i}>
              <p>{v.feedback.summary}</p>
              <ul>
                {v.feedback.improvements.map((text, j) => (
                  <li key={j}>{text}</li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}
