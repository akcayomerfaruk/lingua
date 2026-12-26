import { useTranslation } from 'react-i18next'
import type { ContextLesson } from '../api/learningPath'

/** How the sentence is built, asked for by the user; absent once the question is decided. */
export function LessonHint({ exercise }: { exercise: NonNullable<ContextLesson['exercise']> }) {
  const { t } = useTranslation()
  if (!exercise.hint || exercise.result || exercise.revealed) return null
  return (
    <aside className="book-hint study-hint" role="status">
      <h2>{t('studyFlow.structureHint')}</h2>
      <p>{exercise.hint}</p>
      {!!exercise.hint_steps?.length && (
        <ol>
          {exercise.hint_steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      )}
      {exercise.hint_note && <p className="lesson-quiet-note">{exercise.hint_note}</p>}
    </aside>
  )
}
