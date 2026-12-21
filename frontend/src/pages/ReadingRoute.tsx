import { Navigate, useParams } from 'react-router-dom'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { ReadingPage } from './ReadingPage'
import { ReadingHistoryPage } from './ReadingHistoryPage'

/** Reading where the other practice areas are not available yet: the Java backend. */
export function ReadingRoute() {
  const {sessionId, courseSlug} = useParams()
  const courseId = useLanguageId()
  if (sessionId === 'history') return <ReadingHistoryPage key={courseId} courseId={courseId}/>
  if (sessionId) return <Navigate to={`/languages/${courseSlug}/study/reading`} replace/>
  return <ReadingPage key={courseId} courseId={courseId}/>
}
