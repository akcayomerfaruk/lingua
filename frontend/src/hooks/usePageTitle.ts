import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLanguages } from './useLanguages'
import { findCourseBySlug } from '../lib/courseSlug'
import { langName } from '../lib/langName'

const pageKeys: Record<string, string> = {
  today: 'desk.today',
  words: 'nav.words',
  topics: 'nav.topics',
  study: 'desk.study',
  stats: 'nav.stats',
  labels: 'nav.labels',
}
const studyKeys: Record<string, string> = Object.fromEntries(
  [
    'topics',
    'reading',
    'listening',
    'speaking',
    'chat',
    'writing',
    'shadowing',
    'pronunciation',
  ].map((mode) => [mode, `studio.modes.${mode}`]),
)
studyKeys.vocabulary = 'studio.modes.words'

/** Names the browser tab, most specific part first. */
export function useDocumentTitle(...parts: (string | undefined)[]) {
  const title = [...parts.filter(Boolean), 'Vocafolio'].join(' · ')
  useEffect(() => {
    document.title = title
  }, [title])
}

export function usePageTitle(pathname: string) {
  const { t } = useTranslation()
  const { data: courses } = useLanguages()
  const [, root, slug, page, mode] = pathname.split('/')
  const course = root === 'languages' ? findCourseBySlug(courses ?? [], slug) : undefined
  const key =
    root === 'settings'
      ? 'studio.settings'
      : root === 'languages' && !slug
        ? 'desk.notebooks'
        : course && ((page === 'study' && studyKeys[mode]) || pageKeys[page])
  useDocumentTitle(
    key ? t(key) : undefined,
    course && langName(t, course.target_language.code, course.target_language.name),
  )
}
