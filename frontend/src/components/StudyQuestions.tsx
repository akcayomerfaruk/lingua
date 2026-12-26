import { useTranslation } from 'react-i18next'
import type { ReadingQuestion } from '../api/reading'
import { NavigationIcon } from './NavigationIcon'
import { ErrorNotice } from './ErrorNotice'

export type StudyAnswer = {
  selected: number
  correct: boolean
  answer?: number
  explanation?: string
  evidence?: string
}
export type QuestionChecks = Record<number, { pending: boolean; error?: string }>

export function StudyQuestions({
  id,
  questions,
  results,
  answers,
  checks,
  targetCode,
  disabled,
  onChoose,
  checkAnswer,
  showEvidence,
}: {
  id: string
  questions: ReadingQuestion[]
  results: (StudyAnswer | null)[]
  answers: (number | null)[]
  checks: QuestionChecks
  targetCode?: string
  disabled?: boolean
  onChoose: (index: number, option: number) => void
  checkAnswer: (index: number) => Promise<void>
  showEvidence: (index: number, quote: string) => void
}) {
  const { t } = useTranslation()
  if (!questions.length) return null
  const complete = results.filter(Boolean).length === questions.length
  const open = questions.flatMap((_, index) =>
    answers[index] != null && !results[index] ? [index] : [],
  )
  const answered = questions.filter((_, index) => (answers[index] ?? results[index]) != null).length
  const pending = Object.values(checks).some((check) => check.pending)
  async function checkAll() {
    for (const index of open) await checkAnswer(index)
  }
  return (
    <section id={id} className="reading-questions" aria-label={t('reading.questions')}>
      {complete && (
        <div className="reading-score" role="status">
          <strong>
            {t('reading.scoreSummary', {
              count: results.filter((result) => result?.correct).length,
              total: questions.length,
            })}
          </strong>
          <ol>
            {results.map((result, index) => (
              <li
                key={index}
                className={result?.correct ? 'is-correct' : 'is-wrong'}
                aria-label={`${index + 1}. ${t(result?.correct ? 'reading.verdictCorrect' : 'reading.verdictWrong')}`}
              >
                <span aria-hidden="true">{result?.correct ? '✓' : '×'}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {questions.map((q, index) => {
        const result = results[index]
        const check = checks[index]
        return (
          <fieldset key={index} className="reading-question" aria-busy={check?.pending}>
            <legend lang={targetCode}>
              <span>{index + 1}.</span>
              {q.question}
            </legend>
            {q.options.map((option, i) => {
              const selected = (result?.selected ?? answers[index]) === i
              const correct = result?.answer === i
              return (
                <label
                  className={`${selected ? 'is-selected' : ''} ${correct ? 'is-correct' : ''} ${result && selected && !correct ? 'is-wrong' : ''}`}
                  key={i}
                >
                  <input
                    type="radio"
                    disabled={disabled || check?.pending || !!result}
                    name={`${id}-q-${index}`}
                    checked={selected}
                    onChange={() => onChoose(index, i)}
                  />
                  <span lang={targetCode} dir="auto">
                    {option}
                  </span>
                  {result && (selected || correct) && (
                    <small className="reading-answer-label">
                      <span aria-hidden="true">{correct ? '✓' : '×'}</span>{' '}
                      {t(correct ? 'reading.correctAnswer' : 'reading.yourAnswer')}
                    </small>
                  )}
                </label>
              )
            })}
            {result ? (
              <div
                id={`${id}-feedback-${index}`}
                tabIndex={-1}
                className={`reading-question-feedback ${result.correct ? 'is-correct' : 'is-wrong'}`}
              >
                <div role="status">
                  <strong className="reading-verdict">
                    <span aria-hidden="true">{result.correct ? '✓' : '×'}</span>
                    {t(result.correct ? 'reading.verdictCorrect' : 'reading.verdictWrong')}
                  </strong>
                  <p>{result.explanation}</p>
                </div>
                {result.evidence && (
                  <>
                    <blockquote lang={targetCode} dir="auto">
                      {result.evidence}
                    </blockquote>
                    <button
                      type="button"
                      className="reading-evidence"
                      onClick={() => showEvidence(index, result.evidence!)}
                    >
                      <NavigationIcon name="find-text" />
                      {t('reading.locateEvidence')}
                    </button>
                  </>
                )}
              </div>
            ) : (
              check?.error && <ErrorNotice>{check.error}</ErrorNotice>
            )}
          </fieldset>
        )
      })}
      {!complete && (
        <footer className="book-actions">
          <span className="book-kicker">
            {t('reading.answeredCount', { count: answered, total: questions.length })}
          </span>
          <button
            type="button"
            className="btn-primary"
            disabled={disabled || pending || !open.length}
            onClick={() => void checkAll()}
          >
            {t(
              pending
                ? 'common.loading'
                : open.some((index) => checks[index]?.error)
                  ? 'insights.retry'
                  : 'reading.checkAnswers',
            )}
          </button>
        </footer>
      )}
    </section>
  )
}
