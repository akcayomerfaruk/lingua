import type { ReactNode } from 'react'
import { NavigationIcon } from './NavigationIcon'

/** One choice of a field's list. The focus stays in the field; `active` is where its keys are. */
export function ListOption({
  listId,
  index,
  active,
  selected,
  onActive,
  onChoose,
  children,
}: {
  listId: string
  index: number
  active: boolean
  selected: boolean
  onActive: (index: number) => void
  onChoose: (index: number) => void
  children: ReactNode
}) {
  return (
    <button
      id={`${listId}-option-${index}`}
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={selected}
      data-index={index}
      className={`menu-option ${active ? 'is-highlighted' : ''} ${selected ? 'is-selected' : ''}`}
      onPointerDown={(event) => event.preventDefault()}
      onPointerMove={() => onActive(index)}
      onClick={() => onChoose(index)}
    >
      {children}
      {selected && <NavigationIcon name="check" />}
    </button>
  )
}
