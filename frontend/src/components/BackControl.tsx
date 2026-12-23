import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { NavigationIcon } from './NavigationIcon'

type Props = { children: ReactNode; className?: string; state?: unknown } & (
  { to: string; onClick?: never } | { to?: never; onClick: () => void }
)

export function BackControl({ children, className = '', to, onClick, state }: Props) {
  const content = (
    <>
      <NavigationIcon name="back" />
      <span>{children}</span>
    </>
  )
  const style = `page-back ${className}`
  return to !== undefined ? (
    <Link className={style} to={to} state={state}>
      {content}
    </Link>
  ) : (
    <button type="button" className={style} onClick={onClick}>
      {content}
    </button>
  )
}
