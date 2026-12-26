import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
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

/** On a phone the highlight sits behind the icon instead of the whole link. */
function activeTab(navigation: HTMLElement) {
  const link = navigation.querySelector<HTMLElement>('[aria-current="page"]')
  const icon = link?.querySelector<HTMLElement>('.desk-nav-icon')
  return (icon?.offsetHeight ? icon : link) ?? null
}

function NotebookTabs({ base, section }: { base: string; section: string }) {
  const { t } = useTranslation()
  const navigation = useSlidingIndicator<HTMLElement>(section, activeTab)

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
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    // The fade below the header would wash out the page title before the page moves.
    const mark = () => header.current?.toggleAttribute('data-scrolled', window.scrollY > 8)
    mark()
    window.addEventListener('scroll', mark, { passive: true })
    return () => window.removeEventListener('scroll', mark)
  }, [])

  return (
    <header ref={header} className="notebook-masthead">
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
        <div className="masthead-actions">
          <BackendStatus />
          {actions}
        </div>
      </div>
    </header>
  )
}
