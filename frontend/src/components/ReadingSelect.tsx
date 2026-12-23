import { useEffect, useId, useRef, useState } from 'react'
import { visibleBottom } from '../lib/menuPlacement'
import { NavigationIcon } from './NavigationIcon'
import { NotebookChevron } from './NotebookChevron'
import './reading-select.css'

interface Option {
  value: string
  label: string
}

/** Notebook menu with native-style keyboard selection and one visible focus border. */
export function ReadingSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [up, setUp] = useState(false)
  const [height, setHeight] = useState(280)
  const search = useRef({ text: '', time: 0 })

  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
    }
  }, [open])

  useEffect(() => {
    if (open) optionRefs.current[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function expand() {
    const rect = trigger.current!.getBoundingClientRect()
    const pane = root.current?.closest<HTMLElement>('.modal-body')?.getBoundingClientRect()
    const below = Math.min(visibleBottom() - 16, pane ? pane.bottom - 8 : Infinity) - rect.bottom
    const above = rect.top - Math.max(16, pane ? pane.top + 8 : 0)
    const upward = below < Math.min(280, options.length * 44 + 16) && above > below
    setUp(upward)
    setHeight(Math.max(100, Math.min(280, upward ? above : below)))
    setActive(
      Math.max(
        0,
        options.findIndex((x) => x.value === value),
      ),
    )
    setOpen(true)
  }

  function choose(index: number) {
    onChange(options[index].value)
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="reading-field reading-select" ref={root}>
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-option-${active}` : undefined}
        className={`reading-select-trigger ${open ? 'is-open' : ''}`}
        onClick={() => (open ? setOpen(false) : expand())}
        onKeyDown={(event) => {
          if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault()
            if (!open) {
              expand()
              return
            }
            setActive((index) =>
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? options.length - 1
                  : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) %
                    options.length,
            )
          } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (open) choose(active)
            else expand()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            setOpen(false)
          } else if (event.key === 'Tab') setOpen(false)
          else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const now = Date.now()
            search.current = {
              text:
                (now - search.current.time < 700 ? search.current.text : '') +
                event.key.toLocaleLowerCase(),
              time: now,
            }
            const index = options.findIndex((x) =>
              x.label.toLocaleLowerCase().startsWith(search.current.text),
            )
            if (index >= 0) {
              event.preventDefault()
              if (!open) expand()
              setActive(index)
            }
          }
        }}
      >
        <span id={`${id}-value`}>{options.find((x) => x.value === value)?.label}</span>
        <NotebookChevron />
      </button>
      {open && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className={`menu-panel reading-select-menu ${up ? 'opens-up' : ''}`}
          style={{ maxHeight: height }}
        >
          {options.map((option, index) => (
            <button
              ref={(element) => {
                optionRefs.current[index] = element
              }}
              key={option.value}
              id={`${id}-option-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={option.value === value}
              className={`menu-option ${option.value === value ? 'is-selected' : ''} ${index === active ? 'is-highlighted' : ''}`}
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(index)}
            >
              <span>{option.label}</span>
              {option.value === value && <NavigationIcon name="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
