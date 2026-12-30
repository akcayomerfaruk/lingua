import { useEffect, type ReactNode, type RefObject } from 'react'
import { revealInList } from '../lib/listKeys'
import { ListOption } from './ListOption'
import { MenuPresence } from './MenuPresence'

export type Option = { value: string; label: string }

/** The options under a select field; `useOptionMenu` holds its state. */
export function OptionList({
  id,
  list,
  open,
  label,
  labelledBy,
  options,
  value,
  active,
  onActive,
  onChoose,
  empty,
}: {
  id: string
  list: RefObject<HTMLDivElement | null>
  open: boolean
  label?: string
  labelledBy?: string
  options: Option[]
  value: string
  active: number
  onActive: (index: number) => void
  onChoose: (index: number) => void
  /** Shown when no option is left. */
  empty?: ReactNode
}) {
  useEffect(() => {
    if (open) revealInList(list.current, active)
  }, [open, active, options, list])
  return (
    <MenuPresence>
      {open && (
        <div
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          aria-labelledby={labelledBy}
          popover="manual"
          className="menu-panel field-menu"
        >
          {options.map((option, index) => (
            <ListOption
              key={option.value}
              listId={id}
              index={index}
              active={index === active}
              selected={option.value === value}
              onActive={onActive}
              onChoose={onChoose}
            >
              <span>{option.label}</span>
            </ListOption>
          ))}
          {!options.length && empty}
        </div>
      )}
    </MenuPresence>
  )
}
