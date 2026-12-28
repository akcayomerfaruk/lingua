import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFieldMenu } from '../hooks/useFieldMenu'
import { MenuPresence } from './MenuPresence'
import { ListOption } from './ListOption'
import { NotebookChevron } from './NotebookChevron'
import { isListKey, nextInList, revealInList } from '../lib/listKeys'
import { normalizeSearch } from '../lib/normalizeSearch'

type Option = { value: string; label: string }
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
    normalizeSearch(option.label).includes(normalizeSearch(query ?? '')),
  )

  useFieldMenu(open, root, input, list)

  useEffect(() => {
    if (open) revealInList(list.current, active)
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
          } else if (isListKey(event.key) && (open || event.key.startsWith('Arrow'))) {
            event.preventDefault()
            if (open) setActive((index) => nextInList(event.key, index, filtered.length))
            else expand()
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
              <ListOption
                key={option.value}
                listId={id}
                index={index}
                active={index === active}
                selected={option.value === value}
                onActive={setActive}
                onChoose={choose}
              >
                <span>{option.label}</span>
              </ListOption>
            ))}
            {!filtered.length && <p role="status">{t('usability.noMatches')}</p>}
          </div>
        )}
      </MenuPresence>
    </div>
  )
}
