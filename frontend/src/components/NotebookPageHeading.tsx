import type { ReactNode } from 'react'

export function NotebookPageHeading({
  title,
  description,
  count,
  children,
}: {
  title: string
  description?: string
  /** How many entries the page lists, beside the title; null keeps its place while they load. */
  count?: string | null
  children?: ReactNode
}) {
  return (
    <header className="notebook-heading spread-heading notebook-page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p className="notebook-description">{description}</p>}
        {count !== undefined && <p className="notebook-heading-count">{count ?? '\u00a0'}</p>}
      </div>
      {children}
    </header>
  )
}
