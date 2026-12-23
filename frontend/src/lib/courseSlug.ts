import type { Language } from '../types'

function legacySlug(course: Language): string {
  return [
    course.target_language.code,
    course.native_language.code,
    ...course.helper_languages.map((h) => h.code),
  ].join('-')
}

// Stable identity, independent of language-code separators or display names.
export function courseSlug(course: Language): string {
  return `notebook-${course.id}`
}

export function findCourseBySlug(
  courses: Language[],
  slug: string | undefined,
): Language | undefined {
  if (!slug) return undefined
  const current = courses.find((course) => courseSlug(course) === slug)
  if (current) return current
  const legacy = courses.filter((course) => legacySlug(course) === slug)
  return legacy.length === 1 ? legacy[0] : undefined
}
