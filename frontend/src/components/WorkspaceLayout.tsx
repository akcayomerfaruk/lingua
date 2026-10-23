import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useParams } from 'react-router-dom'
import { useLanguages } from '../hooks/useLanguages'
import { LoadingState } from './LoadingBar'
import { findCourseBySlug } from '../lib/courseSlug'
import { clearSelectedCourseSlug, getSelectedCourseSlug } from '../lib/selectedLanguage'


export function WorkspaceLayout() {
  const { t } = useTranslation()
  const { courseSlug: slug } = useParams()
  const { data: languages, isLoading } = useLanguages()
  const language = findCourseBySlug(languages ?? [], slug)
  if (isLoading) return <LoadingState label={t('common.loading')} />
  if (!language) {
    if (getSelectedCourseSlug() === slug) clearSelectedCourseSlug()
    return <Navigate to="/languages" replace />
  }

  return <Outlet key={language.id} />
}
