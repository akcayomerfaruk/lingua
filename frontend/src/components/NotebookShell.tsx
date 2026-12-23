import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { BackendStatus } from './BackendStatus'
import { CurrentNotebook } from './CurrentNotebook'
import { NavigationIcon } from './NavigationIcon'
import '../notebook-shell.css'

const sections = [
  { route: 'today', label: 'desk.today', icon: 'today' },
  { route: 'words', label: 'nav.words', icon: 'words' },
  { route: 'topics', label: 'nav.topics', icon: 'topics' },
  { route: 'study', label: 'desk.study', icon: 'study' },
  { route: 'stats', label: 'nav.stats', icon: 'journal' },
] as const

function NotebookTabs({ base, section }: { base: string; section: string }) {
  const { t } = useTranslation()
  const navigation = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const nav = navigation.current
    if (!nav) return
    const measure = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]')
      if (!active) {
        delete nav.dataset.indicatorReady
        return
      }
      const icon = active.querySelector<HTMLElement>('.desk-nav-icon')
      const rect = (icon?.offsetHeight ? icon : active).getBoundingClientRect()
      const origin = nav.getBoundingClientRect()
      nav.style.setProperty('--tab-left', `${rect.left - origin.left - nav.clientLeft}px`)
      nav.style.setProperty('--tab-top', `${rect.top - origin.top - nav.clientTop}px`)
      nav.style.setProperty('--tab-width', `${rect.width}px`)
      nav.style.setProperty('--tab-height', `${rect.height}px`)
      nav.dataset.indicatorReady = 'true'
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    nav.querySelectorAll('.desk-nav-item').forEach((link) => observer.observe(link))
    // Paint the measured position once before enabling sliding.
    let frame = 0
    if (!nav.dataset.indicatorAnimate) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          nav.dataset.indicatorAnimate = 'true'
        })
      })
    }
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [section])

  return (
    <nav ref={navigation} aria-label={t('desk.navigation')} className="desk-navigation">
      <span className="desk-nav-indicator" aria-hidden="true" />
      {sections.map(({ route, label, icon }) => {
        const caption = t(label)
        return (
          <Link
            key={route}
            to={`${base}/${route}`}
            aria-current={section === route ? 'page' : undefined}
            className="desk-nav-item"
          >
            <span className="desk-nav-icon">
              <NavigationIcon name={icon} />
            </span>
            <span className="desk-nav-caption" data-label={caption}>
              <span>{caption}</span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

export function NotebookShell({
  actions,
  onCreateNotebook,
}: {
  actions: ReactNode
  onCreateNotebook: () => void
}) {
  const { data: courses } = useLanguages()
  const { pathname, search } = useLocation()
  const [, root, slug, route = 'today'] = pathname.split('/')
  const selected = root === 'languages' ? findCourseBySlug(courses ?? [], slug) : undefined
  const section =
    route === 'labels'
      ? new URLSearchParams(search).get('scope') === 'topic'
        ? 'topics'
        : 'words'
      : ['learn', 'review', 'practice'].includes(route)
        ? 'study'
        : route
  const base = selected ? `/languages/${courseSlug(selected)}` : undefined

  return (
    <header className="notebook-masthead">
      <div className="notebook-container notebook-header">
        <div className="notebook-header-identity">
          <Link to="/languages" className="notebook-brand" aria-label="Lingua">
            lingua
          </Link>
          {selected && courses && (
            <CurrentNotebook
              selected={selected}
              courses={courses}
              section={section}
              onCreate={onCreateNotebook}
            />
          )}
        </div>
        {base && <NotebookTabs base={base} section={section} />}
        <div className="masthead-actions">{actions}</div>
        <BackendStatus />
      </div>
    </header>
  )
}
