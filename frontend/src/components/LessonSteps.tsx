import { useTranslation } from 'react-i18next'
import type { Lesson } from '../api/learningPath'

const STEPS = [
  { stage: 'learn', label: 'lessonNotebook.discover' },
  { stage: 'arrange', label: 'studyFlow.arrange' },
  { stage: 'write', label: 'studyFlow.write' },
  { stage: 'done', label: 'lessonNotebook.completedStep' },
] as const

/** The four steps on top of the lesson; a ring fills with the reading or the right sentences. */
export function LessonSteps({
  lesson: { stage, progress },
  readingProgress,
}: {
  lesson: Lesson
  readingProgress: number
}) {
  const { t } = useTranslation()
  const current = STEPS.findIndex((step) => step.stage === stage)
  const sentences = { arrange: progress.arranged, write: progress.written }
  return (
    <ol className="study-progress" aria-label={t('lessonNotebook.steps')}>
      {STEPS.map((step, index) => {
        const right =
          step.stage === 'arrange' || step.stage === 'write' ? sentences[step.stage] : null
        const fraction =
          right !== null
            ? Math.min(1, right / 5)
            : index === current
              ? readingProgress
              : Number(index < current)
        const done = index < current || (fraction === 1 && step.stage !== 'learn')
        return (
          <li
            key={step.stage}
            className={`lesson-step ${index === current ? 'is-current' : ''} ${done ? 'is-done' : ''}`}
            aria-current={index === current ? 'step' : undefined}
          >
            <span className="lesson-step-marker" aria-hidden="true">
              <svg className="lesson-step-ring" viewBox="0 0 32 32" fill="none">
                <circle className="lesson-step-track" cx="16" cy="16" r="13.5" />
                <circle
                  className="lesson-step-fill"
                  cx="16"
                  cy="16"
                  r="13.5"
                  pathLength="100"
                  strokeDasharray="100"
                  strokeDashoffset={100 - fraction * 100}
                  opacity={fraction > 0 ? 1 : 0}
                />
              </svg>
              {done ? (
                <svg className="lesson-step-check" viewBox="0 0 20 20" fill="none">
                  <path
                    d="m4 10 4 4 8-8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <span className="lesson-step-number">{index + 1}</span>
              )}
            </span>
            <div className="lesson-step-copy">
              <span>{t(step.label)}</span>
              {right !== null && (
                <small aria-label={t('lessonNotebook.completedCount', { count: right })}>
                  {right}/5
                </small>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
