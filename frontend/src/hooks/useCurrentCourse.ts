import { useParams } from 'react-router-dom'
import { useLanguages } from './useLanguages'
import { findCourseBySlug } from '../lib/courseSlug'
import type { Language } from '../types'

export function useCurrentCourse(): Language | undefined {
  const { courseSlug: slug } = useParams()
  const { data: languages } = useLanguages()
  return findCourseBySlug(languages ?? [], slug)
}

export function useLanguageId(): number {
  return useCurrentCourse()?.id ?? 0
}
