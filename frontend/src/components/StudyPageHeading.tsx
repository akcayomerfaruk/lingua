import type { ComponentProps, ReactNode } from 'react'
import { NavigationIcon } from './NavigationIcon'
import '../study-pages.css'

export function StudyPageHeading({title, description, icon, children}: {
  title: string
  description?: string
  icon: ComponentProps<typeof NavigationIcon>['name']
  children?: ReactNode
}) {
  return <header className="reading-history-header study-page-heading">
    <div className="study-page-heading-copy">
      <span className="study-page-icon"><NavigationIcon name={icon}/></span>
      <div>
        <h1 className="session-title" dir="auto">{title}</h1>
        {description && <p className="notebook-description">{description}</p>}
      </div>
    </div>
    {children}
  </header>
}
