import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'

/** The two things to remember from a review: what went well and what to do next. */
export function ReviewHighlights({ good, next }: { good?: string; next?: string }) {
  const { t } = useTranslation()
  if (!good && !next) return null
  return (
    <ul className="review-highlights">
      {good && (
        <li className="is-good">
          <NavigationIcon name="check" />
          <p>
            <strong>{t('studio.strengths')}</strong>
            {good}
          </p>
        </li>
      )}
      {next && (
        <li>
          <NavigationIcon name="forward" />
          <p>
            <strong>{t('chat.nextStep')}</strong>
            {next}
          </p>
        </li>
      )}
    </ul>
  )
}

/** A passage of the learner's text and, where there is one, a better wording. */
export function ReviewChange({
  quote,
  suggestion,
  lang,
}: {
  quote: string
  suggestion?: string
  lang?: string
}) {
  return (
    <p className="review-change" lang={lang} dir="auto">
      <q>{quote}</q>
      {suggestion && (
        <>
          <NavigationIcon name="forward" />
          <ins>{suggestion}</ins>
        </>
      )}
    </p>
  )
}

/** Everything the highlights left out. */
export function ReviewMore({
  strengths,
  improvements,
  children,
}: {
  strengths: string[]
  improvements: string[]
  children?: ReactNode
}) {
  const { t } = useTranslation()
  if (!strengths.length && !improvements.length && !children) return null
  return (
    <details className="review-more">
      <summary>{t('studio.allNotes')}</summary>
      {(
        [
          ['studio.strengths', strengths],
          ['studio.improvements', improvements],
        ] as const
      ).map(
        ([title, notes]) =>
          notes.length > 0 && (
            <div key={title}>
              <h3>{t(title)}</h3>
              <ul>
                {notes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            </div>
          ),
      )}
      {children}
    </details>
  )
}
