import { useTranslation } from 'react-i18next'

/** What came of a finished lesson, at its end and in the history. */
export function LessonOutcome({
  attempts,
  atOnce,
  mistakes,
  hints,
  revealed,
}: {
  attempts?: number
  /** Written at the first attempt and without a hint. */
  atOnce?: number
  mistakes?: number
  hints?: number | null
  revealed?: number | null
}) {
  const { t } = useTranslation()
  return (
    <>
      <div className="lesson-outcome">
        <p>{t('lessonNotebook.sentencesWritten', { count: attempts ?? 0 })}</p>
        <p>{t('lessonNotebook.writtenAtOnce', { count: atOnce ?? 0 })}</p>
      </div>
      <section className="lesson-whole">
        <h3 className="book-kicker">{t('lessonNotebook.wholeLesson')}</h3>
        <dl className="lesson-metrics">
          {(
            [
              ['lessonNotebook.mistakes', mistakes],
              ['studyFlow.hint', hints],
              ['lessonNotebook.answersViewed', revealed],
            ] as const
          ).map(([name, value]) => (
            <div key={name}>
              <dt>{t(name)}</dt>
              <dd>{value ?? 0}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  )
}
