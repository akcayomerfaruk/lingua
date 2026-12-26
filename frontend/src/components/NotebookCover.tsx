import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import '../notebook-library.css'
import { langName } from '../lib/langName'
import { normalizeLanguageSearch } from '../lib/languageSearch'
import type { Language } from '../types'

export type CoverCourse = Pick<Language, 'code' | 'name' | 'native_name'> & {
  native_language: Pick<Language['native_language'], 'code' | 'native_name'> | null
  helper_languages: Pick<Language['helper_languages'][number], 'code' | 'name'>[]
}

/** What stands on a notebook's cover: on the shelf, and while it is being made. */
export function NotebookCover({
  course,
  note,
  children,
}: {
  course: CoverCourse
  note?: string
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const name = langName(t, course.code, course.name)
  const same = normalizeLanguageSearch(course.native_name) === normalizeLanguageSearch(name)
  return (
    <>
      <div className="notebook-cover-topline">
        <span className="notebook-cover-code">{course.code.toUpperCase()}</span>
        {note && <span className="notebook-cover-current">{note}</span>}
      </div>
      <div className="notebook-cover-content">
        <h2>{name}</h2>
        <p className="notebook-cover-local-name" aria-hidden={same || undefined}>
          {!same && course.native_name}
        </p>
        <CourseMeta course={course} />
        {children}
      </div>
    </>
  )
}

export function CourseMeta({ course }: { course: CoverCourse }) {
  const { t } = useTranslation()
  const native = course.native_language
  return (
    <div className="notebook-cover-meta">
      {native && (
        <p>
          <span>{t('languages.nativeLabel')}:</span> {langName(t, native.code, native.native_name)}
        </p>
      )}
      <p
        className="notebook-cover-helpers"
        aria-hidden={course.helper_languages.length === 0 || undefined}
      >
        {course.helper_languages.length > 0 && (
          <>
            <span>{t('languages.helperLabel')}:</span>{' '}
            {course.helper_languages
              .map((helper) => langName(t, helper.code, helper.name))
              .join(', ')}
          </>
        )}
      </p>
    </div>
  )
}
