import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReadingCandidate } from '../api/reading'
import '../explanation.css'
import { ErrorNotice } from './ErrorNotice'
import { Modal } from './Modal'
import { NavigationIcon } from './NavigationIcon'

/** The right meaning among the wrong ones; its place depends on the entry, so it stays put. */
function guesses({ term, meaning, other_meanings = [] }: ReadingCandidate) {
  const options = [...other_meanings]
  if (options.length) options.splice(Array.from(term).length % (options.length + 1), 0, meaning)
  return options
}

/** What a selected word, phrase or sentence means here: first a guess, then the explanation. */
export function ExplanationDialog({
  selection,
  candidate,
  targetCode,
  analyzing,
  error,
  collect,
  onRetry,
  onClose,
}: {
  selection: string
  candidate: ReadingCandidate | null
  targetCode?: string
  analyzing: boolean
  error: string
  /** Left out when the entry cannot or need not be added. */
  collect?: { label: string; busy: boolean; disabled?: boolean; onClick: () => void }
  onRetry: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [guess, setGuess] = useState('')
  const [shown, setShown] = useState<ReadingCandidate | null>(null)
  const options = candidate?.reliable ? guesses(candidate) : []
  const guessing = options.length > 0 && shown !== candidate
  const topic = candidate?.kind === 'topic'
  return (
    <Modal
      title={t('reading.explain')}
      onClose={onClose}
      busy={collect?.busy}
      maxWidth="max-w-xl"
      className="explanation-dialog"
      footer={
        guessing ? (
          <>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setGuess('')
                setShown(candidate)
              }}
            >
              {t('reading.showMeaning')}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!guess}
              onClick={() => setShown(candidate)}
            >
              {t('lessonNotebook.check')}
            </button>
          </>
        ) : collect ? (
          <button
            type="button"
            className="btn-primary"
            disabled={collect.busy || collect.disabled}
            onClick={collect.onClick}
          >
            {collect.busy && <span className="lexicon-spinner" aria-hidden="true" />}
            <span aria-live="polite">{collect.label}</span>
          </button>
        ) : undefined
      }
    >
      <div className="dialog-stack">
        {!candidate?.reliable && (
          <blockquote className="explanation-quote" lang={targetCode} dir="auto">
            {selection}
          </blockquote>
        )}
        {analyzing && (
          <p role="status" className="lexicon-loading">
            <span className="lexicon-spinner" aria-hidden="true" />
            {t('reading.analyzing')}
          </p>
        )}
        {error && (
          <ErrorNotice onRetry={candidate || analyzing ? undefined : onRetry}>{error}</ErrorNotice>
        )}
        {candidate && !candidate.reliable && (
          <div role="status" className="explanation-guidance">
            {candidate.reason && (
              <p>
                {t(
                  candidate.reason === 'incomplete_selection'
                    ? 'reading.incompleteSelection'
                    : 'reading.selectionUnclear',
                )}
              </p>
            )}
            {candidate.explanation && <p>{candidate.explanation}</p>}
            <button type="button" className="btn-secondary" onClick={onClose}>
              {t('reading.selectAgain')}
            </button>
          </div>
        )}
        {candidate?.reliable && (
          <>
            <div className="entry-card">
              <div className="entry-card-heading">
                <h3 className="entry-detail-title" lang={topic ? undefined : targetCode} dir="auto">
                  {candidate.term}
                </h3>
                {candidate.level && <span className="lesson-level">{candidate.level}</span>}
              </div>
              {!guessing && <p className="entry-meaning">{candidate.meaning}</p>}
            </div>
            {guessing ? (
              <>
                <blockquote className="explanation-quote" lang={targetCode} dir="auto">
                  {candidate.example}
                </blockquote>
                <fieldset className="explanation-guess">
                  <legend>{t('reading.guess')}</legend>
                  <div>
                    {options.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={option === guess}
                        onClick={() => setGuess(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            ) : (
              <>
                {guess && options.length > 0 && (
                  <p
                    role="status"
                    className={`explanation-answer${guess === candidate.meaning ? ' is-right' : ''}`}
                  >
                    {guess === candidate.meaning && <NavigationIcon name="check" />}
                    {guess === candidate.meaning
                      ? t('reading.guessRight')
                      : t('reading.guessWrong', { meaning: guess })}
                  </p>
                )}
                {candidate.explanation.trim() !== candidate.meaning.trim() && (
                  <p>{candidate.explanation}</p>
                )}
                {(topic ? candidate.description : candidate.usage) && (
                  <section>
                    <h4>{t('reading.usage')}</h4>
                    <p>{topic ? candidate.description : candidate.usage}</p>
                  </section>
                )}
                {candidate.example && (
                  <figure>
                    <figcaption>{t('reading.sourceExample')}</figcaption>
                    <blockquote className="explanation-quote" lang={targetCode} dir="auto">
                      {candidate.example}
                    </blockquote>
                    <p>{candidate.translation}</p>
                  </figure>
                )}
                {candidate.existing_id && (
                  <p role="status" className="explanation-existing">
                    <NavigationIcon name="notebooks" />
                    {t('reading.existing')}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
