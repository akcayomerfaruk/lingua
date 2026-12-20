import type { ReactNode } from 'react'

export function NotebookPageHeading({title, description, children}: {
  title: string
  description: string
  children?: ReactNode
}) {
  return <header className="notebook-heading spread-heading notebook-page-heading">
    <div><h1>{title}</h1><p className="notebook-description">{description}</p></div>
    {children}
  </header>
}
