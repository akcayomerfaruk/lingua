import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readingApi } from '../api/reading'
import type { LessonSuggestion } from '../api/learningPath'
import { useLexicon } from '../hooks/useLexicon'
import { NavigationIcon } from './NavigationIcon'

/** What the mistakes in an answer show to be worth adding to the notebook; nothing is added unasked. */
export function LessonSuggestions({
  courseId,
  suggestions,
  sentence,
  target,
  disabled,
}: {
  courseId: number
  suggestions: LessonSuggestion[]
  /** The right sentence that the quotes come from. */
  sentence: string
  target: string
  disabled: boolean
}) {
  const { t } = useTranslation()
  const [asked, setAsked] = useState('')
  const [added, setAdded] = useState<string[]>([])
  const { explain, dialogs } = useLexicon(courseId, target, () =>
    setAdded((names) => [...names, asked]),
  )
  function open({ kind, name, quote }: LessonSuggestion) {
    const start = Array.from(sentence.slice(0, positionOf(quote, sentence))).length
    setAsked(name)
    void explain({
      selection: quote,
      start,
      end: start + Array.from(quote).length,
      source: {
        key: `${kind}:${sentence}`,
        explain: (selection) => readingApi.explain(courseId, sentence, selection, kind),
      },
    })
  }
  return (
    <section className="lesson-suggestions" aria-labelledby="lesson-suggestions">
      <h3 id="lesson-suggestions" className="study-builder-heading">
        {t('studyFlow.suggestions')}
      </h3>
      <ul>
        {suggestions.map((suggestion) => {
          const { kind, name } = suggestion
          const saved = added.includes(name)
          return (
            <li key={`${kind}:${name}`}>
              <button
                type="button"
                className="btn-secondary"
                disabled={disabled || saved}
                onClick={() => open(suggestion)}
              >
                <NavigationIcon name={saved ? 'check' : 'plus'} />
                <span lang={kind === 'word' ? target : undefined}>{name}</span>
                <small>{t(saved ? 'studyFlow.suggestionAdded' : `reading.kinds.${kind}`)}</small>
              </button>
            </li>
          )
        })}
      </ul>
      {dialogs}
    </section>
  )
}

/** Where the quote stands as whole words; the server made sure that it does. */
function positionOf(quote: string, sentence: string) {
  const exact = quote.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return sentence.search(new RegExp(`(?<![\\p{L}\\p{N}])${exact}(?![\\p{L}\\p{N}])`, 'u'))
}
