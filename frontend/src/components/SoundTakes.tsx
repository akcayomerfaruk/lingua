import { useTranslation } from 'react-i18next'
import type { SoundTake } from '../api/sound'
import { ClipPlayer } from './ClipPlayer'
import { ReviewChange } from './ReviewNotes'

/** The newest recording comes first; the numbers count from the oldest. */
const takeNumber = (takes: SoundTake[] = [], take: SoundTake) =>
  takes.length - takes.findIndex((other) => other.id === take.id)

/** The recordings of the chosen part. */
export function TakeList({
  takes,
  failed,
  onRetry,
  shown,
  current,
  disabled,
  onChoose,
}: {
  /** All recordings of the session; undefined until they are loaded. */
  takes: SoundTake[] | undefined
  failed: boolean
  onRetry: () => void
  shown: SoundTake[]
  current: number | undefined
  disabled: boolean
  onChoose: (id: number) => void
}) {
  const { t } = useTranslation()
  return (
    <section className="sound-takes" aria-labelledby="sound-takes-heading">
      <h2 id="sound-takes-heading">
        {t('sound.takes')} <span>{t('sound.takeCount', { count: takes?.length || 0 })}</span>
      </h2>
      {failed ? (
        <p role="alert">
          <button className="btn-secondary" onClick={onRetry}>
            {t('sound.retryTakes')}
          </button>
        </p>
      ) : (
        !!takes && !shown.length && <p className="sound-help">{t('sound.noTakes')}</p>
      )}
      <ol className="timeline">
        {[...shown].reverse().map((row) => (
          <li
            key={row.client_id || row.id}
            className={row.id === current ? 'is-current' : undefined}
          >
            <button
              className="sound-take"
              aria-pressed={row.id === current}
              disabled={disabled}
              onClick={() => onChoose(row.id)}
            >
              <strong>{t('path.take', { n: takeNumber(takes, row) })}</strong>
              <span>
                {row.analysis
                  ? t(`sound.reviewStatus.${row.analysis.status}`)
                  : row.duration !== undefined &&
                    t('sound.seconds', { count: Math.round(row.duration) })}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The chosen recording with what was said about it. */
export function TakeCard({
  takes,
  take,
  src,
  title,
  language,
  active,
  disabled,
  onEvaluate,
  onRemove,
  onError,
}: {
  takes: SoundTake[] | undefined
  take: SoundTake
  src: string
  title: string
  language: string | undefined
  /** An archived session can only be listened to. */
  active: boolean
  disabled: boolean
  onEvaluate: () => void
  onRemove: () => void
  onError: () => void
}) {
  const { t } = useTranslation()
  return (
    <article className="sound-take-card sound-own">
      <div className="sound-row">
        <span className="book-kicker">{t('sound.you')}</span>
        <ClipPlayer src={src} title={title} disabled={disabled} onError={onError} />
      </div>
      <div className="sound-take-actions">
        <strong>{t('path.take', { n: takeNumber(takes, take) })}</strong>
        {active && !take.analysis && (
          <button className="btn-secondary" disabled={disabled} onClick={onEvaluate}>
            {t('sound.reviewTake')}
          </button>
        )}
        {active && (
          <button className="btn-ghost" disabled={disabled} onClick={onRemove}>
            {t('common.delete')}
          </button>
        )}
      </div>
      {take.silent && <p className="sound-help">{t('sound.errors.recording_silent')}</p>}
      {active && !take.analysis && <p className="sound-help">{t('sound.analysisPrivacy')}</p>}
      {take.analysis && (
        <div className="sound-feedback chat-review">
          <h3 tabIndex={-1} data-review-id={take.id}>
            {t(`sound.reviewStatus.${take.analysis.status}`)}
          </h3>
          <p>{take.analysis.summary}</p>
          <div className="review-corrections">
            {take.analysis.observations.map((o, i) => (
              <article key={i}>
                <ReviewChange quote={o.quote} lang={language} />
                <p>{o.explanation}</p>
                <p>{o.practice}</p>
              </article>
            ))}
          </div>
          <p className="sound-next">{take.analysis.next_step}</p>
          <details>
            <summary>{t('sound.heard')}</summary>
            <p lang={language}>{take.analysis.transcript}</p>
            <small>{take.analysis.model}</small>
          </details>
          <small>{t('sound.feedbackScope')}</small>
        </div>
      )}
    </article>
  )
}
