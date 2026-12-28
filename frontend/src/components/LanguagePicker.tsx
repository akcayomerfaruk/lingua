import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LangRef } from '../api/languages'
import type { LanguageBrief } from '../types'
import { langName } from '../lib/langName'
import { useFieldMenu } from '../hooks/useFieldMenu'
import { normalizeSearch } from '../lib/normalizeSearch'
import { isListKey, nextInList, revealInList } from '../lib/listKeys'
import { MenuPresence } from './MenuPresence'
import { ListOption } from './ListOption'
import { NotebookChevron } from './NotebookChevron'
import SearchField from './SearchField'

export function LanguagePicker({
  labelText,
  options,
  value,
  onChange,
  disabled = false,
  id: suppliedId,
  invalid,
  describedBy,
}: {
  labelText?: string
  options: LanguageBrief[]
  value: LangRef | null
  onChange: (value: LangRef | null) => void
  disabled?: boolean
  id?: string
  invalid?: boolean
  describedBy?: string
}) {
  const { t } = useTranslation()
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const results = useRef<HTMLDivElement>(null)
  useFieldMenu(open && !disabled, root, trigger, panel)
  const selected = options.find((option) => option.id === value?.id)
  const filtered = options.filter((option) =>
    normalizeSearch(
      `${langName(t, option.code, option.name)} ${option.name} ${option.native_name} ${option.code}`,
    ).includes(normalizeSearch(query)),
  )
  const close = () => {
    setOpen(false)
    setQuery('')
    trigger.current?.focus({ preventScroll: true })
  }
  const choose = (index: number) => {
    if (filtered[index]) {
      onChange({ id: filtered[index].id })
      close()
    }
  }

  useEffect(() => {
    if (open) revealInList(results.current, active)
  }, [open, active, query])

  return (
    <div
      ref={root}
      className="notebook-language-picker"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false)
          setQuery('')
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
      }}
    >
      <button
        id={id}
        ref={trigger}
        type="button"
        disabled={disabled}
        className="notebook-language-trigger"
        aria-label={labelText ?? t('languages.helperLangs')}
        aria-expanded={open && !disabled}
        aria-controls={open ? `${id}-options` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => {
          setOpen(!open)
          setQuery('')
          setActive(0)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault()
            setOpen(true)
            setActive(0)
          }
        }}
      >
        {selected ? (
          <>
            <span className="notebook-language-code">{selected.code.toUpperCase()}</span>
            <span className="notebook-language-name">
              <strong>{langName(t, selected.code, selected.name)}</strong>
              {normalizeSearch(selected.native_name) !==
                normalizeSearch(langName(t, selected.code, selected.name)) && (
                <small>{selected.native_name}</small>
              )}
            </span>
          </>
        ) : (
          <span className="notebook-language-placeholder">{t('languages.selectPlaceholder')}</span>
        )}
        <NotebookChevron />
      </button>
      <MenuPresence>
        {open && !disabled && (
          <div
            ref={panel}
            id={`${id}-options`}
            popover="manual"
            className="menu-panel field-menu notebook-language-options"
          >
            <SearchField
              autoFocus={matchMedia('(pointer: fine)').matches}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={filtered[active] ? `${id}-option-${active}` : undefined}
              aria-label={t('notebookLibrary.searchLanguage')}
              placeholder={t('notebookLibrary.searchLanguage')}
              autoComplete="off"
              name={`${id}-search`}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Enter') {
                  event.preventDefault()
                  choose(active)
                } else if (isListKey(event.key)) {
                  event.preventDefault()
                  setActive((index) => nextInList(event.key, index, filtered.length))
                }
              }}
            />
            <div
              ref={results}
              id={`${id}-list`}
              role="listbox"
              aria-label={labelText ?? t('languages.helperLangs')}
              className="notebook-language-results"
            >
              {filtered.map((option, index) => (
                <ListOption
                  key={option.id}
                  listId={id}
                  index={index}
                  active={index === active}
                  selected={option.id === value?.id}
                  onActive={setActive}
                  onChoose={choose}
                >
                  <span className="notebook-language-code">{option.code.toUpperCase()}</span>
                  <span>{langName(t, option.code, option.name)}</span>
                </ListOption>
              ))}
              {!filtered.length && <p role="status">{t('usability.noMatches')}</p>}
            </div>
          </div>
        )}
      </MenuPresence>
    </div>
  )
}
