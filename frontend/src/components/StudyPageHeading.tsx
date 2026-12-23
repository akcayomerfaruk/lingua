import type { ComponentProps, ReactNode } from 'react'
import { NavigationIcon } from './NavigationIcon'
import '../study-pages.css'

/** The icon of each study area; "study" itself stays the menu's icon. */
const areaIcons = {
  grammar: 'topics',
  reading: 'reading',
  listening: 'headphones',
  speaking: 'microphone',
  chat: 'chat',
  writing: 'writing',
  shadowing: 'shadowing',
  pronunciation: 'pronunciation',
} as const

export function StudyPageHeading({
  title,
  description,
  icon,
  tabs,
  children,
}: {
  title: string
  description?: string
  icon: ComponentProps<typeof NavigationIcon>['name'] | keyof typeof areaIcons
  /** The heading then joins the sheet that follows it within .study-tabbed. */
  tabs?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="reading-history-header study-page-heading">
      <div className="study-page-heading-copy">
        <span className="study-page-icon">
          <NavigationIcon
            name={
              icon in areaIcons
                ? areaIcons[icon as keyof typeof areaIcons]
                : (icon as ComponentProps<typeof NavigationIcon>['name'])
            }
          />
        </span>
        <div>
          <h1 className="session-title" dir="auto">
            {title}
          </h1>
          {description && <p className="notebook-description">{description}</p>}
        </div>
      </div>
      {children}
      {tabs}
    </header>
  )
}
