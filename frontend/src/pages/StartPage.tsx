import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { LoadingState } from '../components/LoadingBar'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { clearSelectedCourseSlug, getSelectedCourseSlug } from '../lib/selectedLanguage'

export function StartPage() {
  const { t } = useTranslation()
  const { search } = useLocation()
  const { data, isLoading, isError, refetch } = useLanguages()
  const selected = getSelectedCourseSlug()
  const course = findCourseBySlug(data ?? [], selected ?? undefined)
  useEffect(() => {
    if (!isLoading && !isError && selected && !course) clearSelectedCourseSlug()
  }, [isLoading, isError, selected, course])

  // Keep explicit creation links usable even when a recent notebook exists.
  if (new URLSearchParams(search).get('create') === '1') return <Navigate to={`/languages${search}`} replace />
  if (isLoading) return <LoadingState label={t('common.loading')} />
  if (isError) return <div role="alert"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void refetch()}>{t('insights.retry')}</button></div>
  return <Navigate to={course ? `/languages/${courseSlug(course)}/today${search}` : `/languages${search}`} replace />
}
