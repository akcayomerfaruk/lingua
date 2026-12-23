import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useMatch, useParams } from 'react-router-dom'
import { useLanguages } from '../hooks/useLanguages'
import { StudyModeContext } from '../hooks/useStudyMode'
import { LoadingState } from './LoadingBar'
import { NotebookLoadError } from './NotebookLoadError'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import {
  clearSelectedCourseSlug,
  getSelectedCourseSlug,
  setSelectedCourseSlug,
} from '../lib/selectedLanguage'

export function WorkspaceLayout() {
  const { t } = useTranslation()
  const { courseSlug: slug } = useParams()
  const studyMode = useMatch('/languages/:courseSlug/study/:mode/*')?.params.mode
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

  return (
    <StudyModeContext.Provider value={studyMode}>
      <div className="desk-content" data-notebook-ready={language.id} data-study-mode={studyMode}>
        <Outlet key={language.id} />
      </div>
    </StudyModeContext.Provider>
  )
}
