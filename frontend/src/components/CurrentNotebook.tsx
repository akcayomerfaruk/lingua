import { useTranslation } from 'react-i18next'
import type { Language } from '../types'
import { langName } from '../lib/langName'


export function CurrentNotebook({ selected, loading, error, courses = [] }: {
  selected?: Language
  courses?: Language[]
  loading: boolean
  error: boolean
}) {
  const { t } = useTranslation()
  return <div className="current-notebook">
    <p className="notebook-eyebrow">{t('desk.current')}</p>
    {loading ? <p role="status">{t('common.loading')}</p> : error ? <p role="alert">{t('desk.loadError')}</p> : selected &&
      <div className="current-notebook-details">
        <NotebookIdentity course={selected}/>
        {(courses.length ? courses : [selected]).map(course => <NotebookIdentity key={course.id} course={course} measure/>)}
      </div>}
  </div>
}

function NotebookIdentity({course, measure = false}: {course: Language; measure?: boolean}) {
  const {t} = useTranslation()
  const helpers = course.helper_languages.map(language => langName(t, language.code, language.name)).join(', ')
  return <div className={`current-notebook-identity ${measure ? 'current-notebook-measure' : ''}`} aria-hidden={measure || undefined}>
    <span className="notebook-mini-cover" aria-hidden="true">{course.code.slice(0, 2).toUpperCase()}</span>
    <div className="min-w-0 flex-1">
      <strong>{langName(t, course.code, course.name)}</strong>
      <small>{t('notebook.native', {language: langName(t, course.native_language.code, course.native_language.name)})}</small>
      {(helpers || measure) && <small className={measure ? 'notebook-helper-space' : undefined}>{helpers && <>{t('languages.helperLabel')}: {helpers}</>}</small>}
    </div>
  </div>
}
