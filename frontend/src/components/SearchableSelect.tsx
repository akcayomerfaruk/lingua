import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOptionMenu } from '../hooks/useOptionMenu'
import { isListKey, nextInList } from '../lib/listKeys'
import { normalizeSearch } from '../lib/normalizeSearch'
import { NotebookChevron } from './NotebookChevron'
import { OptionList, type Option } from './OptionList'

/** A select field whose options can be found by typing. */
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
  const input = useRef<HTMLInputElement>(null)
  const { id, field, list, open, setOpen, active, setActive, expand } = useOptionMenu(
    input,
    options,
    value,
  )
  const [query, setQuery] = useState<string | null>(null)
  const selectedLabel = value ? (options.find((option) => option.value === value)?.label ?? '') : ''
  const filtered = options.filter((option) =>
    normalizeSearch(option.label).includes(normalizeSearch(query ?? '')),
  )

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
      ref={field}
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
      <OptionList
        id={id}
        list={list}
        open={open}
        label={label}
        options={filtered}
        value={value}
        active={active}
        onActive={setActive}
        onChoose={choose}
        empty={<p role="status">{t('usability.noMatches')}</p>}
      />
    </div>
  )
}
