import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../hooks/useLanguages'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { getSelectedCourseSlug } from '../lib/selectedLanguage'
import { CurrentNotebook } from './CurrentNotebook'


export function NotebookShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { data: courses, isLoading, isError } = useLanguages()
  const { pathname, search } = useLocation()
  const labelsPage = pathname.endsWith('/labels')
  const topicLabels = labelsPage && new URLSearchParams(search).get('scope') === 'topic'
  const routeSlug = pathname.split('/')[2]
  const selected = findCourseBySlug(courses ?? [], routeSlug || getSelectedCourseSlug() || '') ?? courses?.[0]
  const base = selected ? `/languages/${courseSlug(selected)}` : '/languages'
  const items = [
    { to: '/', label: t('desk.today'), active: pathname === '/' || pathname.endsWith('/today') },
    { to: `${base}/words`, label: t('nav.words'), active: (pathname.endsWith('/words') && !pathname.endsWith('/study/words')) || (labelsPage && !topicLabels) },
    { to: `${base}/topics`, label: t('nav.topics'), active: (pathname.endsWith('/topics') && !pathname.endsWith('/study/topics')) || topicLabels },
    { to: `${base}/study`, label: t('desk.study'), active: /\/(study|practice)(\/|$)|\/(learn|review)$/.test(pathname) },
    { to: `${base}/stats`, label: t('nav.stats'), active: pathname.endsWith('/stats') },
  ]
  return <div className="desk-shell">
    <aside className="desk-sidebar">
      <CurrentNotebook selected={selected} loading={isLoading} error={isError}/>
      <NavLink className={({isActive}) => `desk-manage desk-nav-item ${isActive ? 'is-active' : ''}`} to="/languages" end>{t('desk.notebooks')}</NavLink>
      <nav aria-label={t('desk.navigation')} className="desk-navigation">
        {items.filter((_,i)=>selected || i===0).map(item=><Link key={item.label} to={item.to} aria-current={item.active ? 'page' : undefined} className={`desk-nav-item ${item.active ? 'is-active' : ''}`}>{item.label}</Link>)}
        <NavLink className={({isActive}) => `desk-nav-item ${isActive ? 'is-active' : ''}`} to="/settings">{t('studio.settings')}</NavLink>
      </nav>

    </aside>
    <div className="desk-content">
      {children}
    </div>
  </div>
}

