import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { CurrentNotebook } from './CurrentNotebook'
import { NavigationIcon } from './NavigationIcon'
import { SettingsBackButton } from './SettingsBackButton'
import { NotebookChevron } from './NotebookChevron'


export function NotebookShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { data: courses, isLoading, isError } = useLanguages()
  const { pathname, search } = useLocation()
  const [navigationOpen, setNavigationOpen] = useState(false)
  const params = new URLSearchParams(search)
  const activeLesson = /\/study\/(vocabulary|topics)$/.test(pathname) && ['lesson','word','topic'].some(key => Number(params.get(key)) > 0)
  const labelsPage = pathname.endsWith('/labels')
  const topicLabels = labelsPage && new URLSearchParams(search).get('scope') === 'topic'
  const routeSlug = pathname.split('/')[2]
  const selected = findCourseBySlug(courses ?? [], routeSlug)
  const base = selected ? `/languages/${courseSlug(selected)}` : '/languages'
  const items = [
    { to: `${base}/today`, label: t('desk.today'), active: pathname.endsWith('/today') },
    { to: `${base}/words`, label: t('nav.words'), active: (pathname.endsWith('/words') && !pathname.endsWith('/study/words')) || (labelsPage && !topicLabels) },
    { to: `${base}/topics`, label: t('nav.topics'), active: (pathname.endsWith('/topics') && !pathname.endsWith('/study/topics')) || topicLabels },
    { to: `${base}/study`, label: t('desk.study'), active: /\/(study|practice)(\/|$)|\/(learn|review)$/.test(pathname) },
    { to: `${base}/stats`, label: t('nav.stats'), active: pathname.endsWith('/stats') },
  ]
  if (!/^\/languages\/[^/]+/.test(pathname)) return <>
    {pathname === '/settings' && <SettingsBackButton/>}
    {children}
  </>
  return <div className={`desk-shell ${pathname.endsWith('/today') ? 'is-today' : ''} ${activeLesson ? 'has-active-lesson' : ''}`}>
    <aside className="desk-sidebar">
      <Link className="notebook-back nav-control" to="/languages"><span className="nav-control-icon"><NavigationIcon name="notebooks"/></span><span className="nav-control-label">{t('desk.notebooks')}</span></Link>
      {activeLesson && <button className="lesson-nav-toggle" type="button" aria-expanded={navigationOpen} aria-controls="lesson-notebook-navigation" onClick={() => setNavigationOpen(value => !value)}>{t('desk.navigation')}<NotebookChevron/></button>}
      <div id={activeLesson ? 'lesson-notebook-navigation' : undefined} className={`desk-sidebar-content ${navigationOpen ? 'is-open' : ''}`}>
      <CurrentNotebook selected={selected} courses={courses} loading={isLoading} error={isError}/>
      {(!isError || selected) && <nav aria-label={t('desk.navigation')} className="desk-navigation">
        {items.filter((_,i)=>selected || i===0).map(item=><Link key={item.label} to={item.to} aria-current={item.active ? 'page' : undefined} className={`desk-nav-item ${item.active ? 'is-active' : ''}`}>{item.label}</Link>)}
      </nav>}
      </div>
    </aside>
    <div className="desk-content">
      {children}
    </div>
  </div>
}

