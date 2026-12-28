import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useNotebookPopover } from '../hooks/useNotebookPopover'
import { courseSlug } from '../lib/courseSlug'
import { langName } from '../lib/langName'
import type { Language } from '../types'
import { MenuPresence } from './MenuPresence'
import { NavigationIcon } from './NavigationIcon'
import { NotebookChevron } from './NotebookChevron'

export function CurrentNotebook({
  selected,
  courses,
  section,
  onCreate,
}: {
  selected: Language
  courses: Language[]
  section: string
  onCreate: () => void
}) {
  const { t } = useTranslation()
  const { pathname, search, hash } = useLocation()
  const { open, setOpen, close, ref, id, onKeyDown } = useNotebookPopover({ place: false })
  const name = langName(t, selected.code, selected.name)

  return (
    <div className="notebook-switcher" ref={ref} onKeyDown={onKeyDown}>
      <button
        type="button"
        className="nav-control notebook-switcher-trigger"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${t('desk.current')}: ${name}`}
        onClick={() => setOpen((value) => !value)}
      >
        <NotebookCode course={selected} />
        <span className="notebook-switcher-name">{name}</span>
        <NotebookChevron />
      </button>
      {open && (
        <button
          type="button"
          className="notebook-switcher-backdrop"
          tabIndex={-1}
          aria-label={t('common.close')}
          onClick={close}
        />
      )}
      <MenuPresence>
        {open && (
          <div
            id={id}
            className="notebook-switcher-panel"
            role="group"
            aria-label={t('notebookLibrary.switcherTitle')}
          >
            <p className="notebook-switcher-heading">{t('notebookLibrary.switcherTitle')}</p>
            <ul className="notebook-switcher-list">
              {courses.map((course) => {
                const active = course.id === selected.id
                return (
                  <li key={course.id}>
                    <Link
                      to={
                        active
                          ? pathname + search + hash
                          : `/languages/${courseSlug(course)}/${section}`
                      }
                      aria-current={active ? 'true' : undefined}
                      className="notebook-switcher-option"
                      onClick={(event) => {
                        if (active) event.preventDefault()
                        close()
                      }}
                    >
                      <NotebookCode course={course} />
                      <span className="notebook-switcher-copy">
                        <strong>{langName(t, course.code, course.name)}</strong>
                        <small>
                          {t('notebook.native', {
                            language: langName(
                              t,
                              course.native_language.code,
                              course.native_language.name,
                            ),
                          })}
                        </small>
                        {course.helper_languages.length > 0 && (
                          <small>
                            {t('languages.helperLabel')}:{' '}
                            {course.helper_languages
                              .map((helper) => langName(t, helper.code, helper.name))
                              .join(', ')}
                          </small>
                        )}
                      </span>
                      {active && <NavigationIcon name="check" />}
                    </Link>
                  </li>
                )
              })}
            </ul>
            <div className="notebook-switcher-actions">
              <button
                type="button"
                className="notebook-switcher-option"
                onClick={() => {
                  close()
                  onCreate()
                }}
              >
                <NavigationIcon name="plus" />
                {t('notebookLibrary.new')}
              </button>
              <Link to="/languages" className="notebook-switcher-option" onClick={close}>
                <NavigationIcon name="notebooks" />
                {t('notebookLibrary.all')}
              </Link>
            </div>
          </div>
        )}
      </MenuPresence>
    </div>
  )
}

function NotebookCode({ course }: { course: Language }) {
  return (
    <span className="notebook-switcher-code" data-color={course.color} aria-hidden="true">
      {course.code.slice(0, 2).toUpperCase()}
    </span>
  )
}
