import { useTranslation } from 'react-i18next'
import type { LessonQuestion } from '../api/learningPath'

/** Help with writing a sentence: its parts in order, opened one by one; absent once the question is decided. */
export function LessonHint({
  exercise,
  langCode,
  onOpen,
}: {
  exercise: LessonQuestion
  langCode: string
  onOpen: (part: number) => void
}) {
  const { t } = useTranslation()
  const { hint, hints_left: left } = exercise
  if (!hint || exercise.result || exercise.revealed) return null
  return (
    <aside className="book-hint study-hint" aria-live="polite">
      <h2>{t('studyFlow.sentenceOrder')}</h2>
      <p>{t(left ? 'studyFlow.openPart' : 'studyFlow.partsOpened')}</p>
      <ol className="study-hint-parts">
        {hint.parts.map(({ meaning, text, gap }, index) => {
          const closed = text === null
          return (
            <li key={index}>
              {/* Stays focusable, so the keyboard keeps its place after opening a part. */}
              <button
                type="button"
                className={closed && !left ? 'is-shut' : undefined}
                aria-disabled={!closed || !left}
                onClick={() => {
                  if (closed && left) onOpen(index)
                }}
              >
                <span className="study-hint-number" aria-hidden="true">
                  {index + 1}
                </span>
                <span>{meaning}</span>
                {closed ? (
                  <span className="study-hint-closed" aria-hidden="true">
                    {gap && '____'}
                    <span className="study-hint-slot" />
                  </span>
                ) : (
                  <span className="study-hint-text" lang={langCode} dir="auto">
                    {text}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
