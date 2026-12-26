import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { localDayKey } from '../lib/localDayKey'
import type { LearningStatus } from '../types'

/** Opens the lesson of a word or topic; absent while its next review lies ahead. */
export function EntryStudyLink({
  kind,
  id,
  title,
  status,
  nextReview,
}: {
  kind: 'word' | 'topic'
  id: number
  title: string
  status: LearningStatus
  nextReview: string | null
}) {
  const { t } = useTranslation()
  const { courseSlug } = useParams()
  const mode =
    status === 'new' || status === 'learning'
      ? 'learn'
      : status === 'reviewing' && nextReview && nextReview <= localDayKey(new Date())
        ? 'review'
        : null
  if (!mode) return null
  const area = kind === 'word' ? 'vocabulary' : 'topics'
  return (
    <Link
      className="btn-primary book-main"
      to={`/languages/${courseSlug}/study/${area}?${kind}=${id}&mode=${mode}`}
      state={{ studyTitle: title }}
    >
      {t(mode === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}
    </Link>
  )
}
