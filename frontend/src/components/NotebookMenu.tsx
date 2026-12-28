import type { ReactNode } from 'react'
import { useNotebookPopover } from '../hooks/useNotebookPopover'
import { MenuPresence } from './MenuPresence'
import { NavigationIcon } from './NavigationIcon'
import { NotebookChevron } from './NotebookChevron'

/** The one menu of the app: a button, its panel, and a panel that always stays in view. */
export function NotebookMenu({
  trigger,
  triggerClass = 'btn-ghost',
  label,
  busy,
  disabled,
  status,
  chevron = <NotebookChevron />,
  className = '',
  panelClass = '',
  panelLabel,
  children,
}: {
  trigger: ReactNode
  triggerClass?: string
  /** Accessible name, when the visible text is not enough. */
  label?: string
  busy?: boolean
  disabled?: boolean
  status?: string
  chevron?: ReactNode
  className?: string
  panelClass?: string
  panelLabel?: string
  children: ReactNode | ((close: () => void) => ReactNode)
}) {
  const { open, setOpen, close, ref, id, onKeyDown } = useNotebookPopover()
  return (
    <div ref={ref} onKeyDown={onKeyDown} className={`notebook-menu ${className}`}>
      <button
        type="button"
        className={triggerClass}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        aria-busy={busy}
        disabled={disabled}
        data-status={status}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger}
        {chevron}
      </button>
      <MenuPresence>
        {open && (
          <div
            id={id}
            className={`menu-panel notebook-popover ${panelClass}`}
            role={panelLabel ? 'group' : undefined}
            aria-label={panelLabel}
          >
            {typeof children === 'function' ? children(close) : children}
          </div>
        )}
      </MenuPresence>
    </div>
  )
}

/** `selected` is left out for an action and set for a choice. */
export function MenuOption({
  selected,
  danger = false,
  disabled,
  lang,
  icon,
  onSelect,
  children,
}: {
  selected?: boolean
  danger?: boolean
  disabled?: boolean
  lang?: string
  icon?: ReactNode
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      lang={lang}
      className={`menu-option ${danger ? 'is-danger' : ''} ${selected ? 'is-selected' : ''}`}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
    >
      {icon}
      <span>{children}</span>
      {selected && <NavigationIcon name="check" />}
    </button>
  )
}
