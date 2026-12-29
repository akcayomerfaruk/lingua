import { useTranslation } from 'react-i18next'
import type { ContextLesson } from '../api/learningPath'

/** Help with writing a sentence, as far as it was asked for; absent once the question is decided. */
export function LessonHint({
  exercise,
  langCode,
}: {
  exercise: NonNullable<ContextLesson['exercise']>
  langCode: string
}) {
  const { t } = useTranslation()
  const { hint } = exercise
  if (!hint || exercise.result || exercise.revealed) return null
  return (
    <aside className="book-hint study-hint" role="status">
      <h2>{t('studyFlow.sideWords')}</h2>
      <dl className="study-hint-words">
        {hint.words.map(({ meaning, word }) => (
          <div key={word}>
            <dt>{meaning}</dt>
            <dd lang={langCode}>{word}</dd>
          </div>
        ))}
      </dl>
      {hint.skeleton && (
        <>
          <h2>{t('studyFlow.structureHint')}</h2>
          <p className="study-hint-skeleton">{hint.skeleton}</p>
        </>
      )}
    </aside>
  )
}
