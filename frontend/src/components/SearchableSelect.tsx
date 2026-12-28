import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFieldMenu } from '../hooks/useFieldMenu'
import { MenuPresence } from './MenuPresence'
import { NavigationIcon } from './NavigationIcon'
import { NotebookChevron } from './NotebookChevron'

type Option = { value: string; label: string }
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .trim()

export function SearchableSelect({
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
  const { t } = useTranslation()
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const selectedLabel = value ? (options.find((option) => option.value === value)?.label ?? '') : ''
  const filtered = options.filter((option) =>
    normalize(option.label).includes(normalize(query ?? '')),
  )

  useFieldMenu(open, root, input, list)

  useEffect(() => {
    if (!open) return
    const option = list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    const menu = list.current
    if (!option || !menu) return
    // Scroll only the options, never the form or the page behind it.
    if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight
    }
  }, [active, open, query])

  function expand() {
    setActive(
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    )
    setOpen(true)
  }

  function close() {
    setOpen(false)
    setQuery(null)
  }
  function choose(index: number) {
    if (!filtered[index]) return
    onChange(filtered[index].value)
    close()
    input.current?.focus({ preventScroll: true })
  }

  return (
    <div
      ref={root}
      className="searchable-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close()
      }}
    >
      <input
        ref={input}
        className="input searchable-select-input"
        role="combobox"
        aria-label={label}
        placeholder={options.find((option) => option.value === '')?.label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-haspopup="listbox"
        autoComplete="off"
        spellCheck={false}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open && filtered[active] ? `${id}-option-${active}` : undefined}
        value={query ?? selectedLabel}
        onFocus={(event) => {
          expand()
          event.currentTarget.select()
        }}
        onClick={() => {
          if (!open) expand()
        }}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
          if (!event.target.value) onChange('')
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape' && open) {
            event.preventDefault()
            event.stopPropagation()
            close()
          } else if (event.key === 'Tab') close()
          else if (event.key === 'Enter' && open) {
            event.preventDefault()
            choose(active)
          } else if (
            ['ArrowDown', 'ArrowUp'].includes(event.key) ||
            (open && ['Home', 'End'].includes(event.key))
          ) {
            event.preventDefault()
            if (!open) {
              expand()
              return
            }
            if (filtered.length)
              setActive((index) =>
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? filtered.length - 1
                    : (index + (event.key === 'ArrowDown' ? 1 : -1) + filtered.length) %
                      filtered.length,
              )
          }
        }}
      />
      <NotebookChevron />
      <MenuPresence>
        {open && (
          <div
            ref={list}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            popover="manual"
            className="menu-panel field-menu"
          >
            {filtered.map((option, index) => (
              <button
                key={option.value}
                id={`${id}-option-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={option.value === value}
                data-index={index}
                className={`menu-option ${index === active ? 'is-highlighted' : ''} ${option.value === value ? 'is-selected' : ''}`}
                onPointerDown={(event) => event.preventDefault()}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(index)}
              >
                <span>{option.label}</span>
                {option.value === value && <NavigationIcon name="check" />}
              </button>
            ))}
            {!filtered.length && <p role="status">{t('usability.noMatches')}</p>}
          </div>
        )}
      </MenuPresence>
    </div>
  )
}
