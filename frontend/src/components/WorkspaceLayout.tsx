import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useParams } from 'react-router-dom'
import { useLanguages } from '../hooks/useLanguages'
import { LoadingState } from './LoadingBar'
import { NotebookLoadError } from './NotebookLoadError'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { clearSelectedCourseSlug, getSelectedCourseSlug, setSelectedCourseSlug } from '../lib/selectedLanguage'


export function WorkspaceLayout() {
  const { t } = useTranslation()
  const { courseSlug: slug } = useParams()
  const { data: languages, isLoading, isError, isFetching, refetch } = useLanguages()
  const language = findCourseBySlug(languages ?? [], slug)
  useEffect(() => {
    if (language) setSelectedCourseSlug(courseSlug(language))
    else if (!isLoading && !isError && getSelectedCourseSlug() === slug) clearSelectedCourseSlug()
  }, [language, isLoading, isError, slug])
  if (isLoading) return <LoadingState label={t('common.loading')} />
  if (isError) return <NotebookLoadError retrying={isFetching} onRetry={() => void refetch()} />
  if (!language) {
    return <Navigate to="/languages" replace />
  }

  return <div data-notebook-ready={language.id}><Outlet key={language.id} /></div>
}
