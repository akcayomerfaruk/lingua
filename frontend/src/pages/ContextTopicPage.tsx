import { useParams, Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ContextStudyPage } from '../components/ContextStudyPage'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { practiceApi } from '../api/practice'

export function ContextTopicPage() {
  const {sessionId} = useParams()
  return sessionId ? <LegacyTopicRedirect/> : <ContextStudyPage kind="topic"/>
}

function LegacyTopicRedirect() {
  const {courseSlug, sessionId} = useParams()
  const id = useLanguageId()
  const {t} = useTranslation()
  const session = useQuery({queryKey:['practice',id,sessionId],queryFn:() => practiceApi.get(id,Number(sessionId))})
  if (session.isError) return <div role="alert"><p>{t('studio.error')}</p><button className="btn-secondary" onClick={() => void session.refetch()}>{t('insights.retry')}</button></div>
  if (!session.data) return <p>{t('common.loading')}</p>
  return <Navigate to={`/languages/${courseSlug}/study${session.data.mode === 'grammar' || session.data.state.program ? '/topics' : ''}`} replace/>
}
