import { useEffect, useRef } from 'react'
import { useOptionMenu } from '../hooks/useOptionMenu'
import { isListKey, nextInList } from '../lib/listKeys'
import { NotebookChevron } from './NotebookChevron'
import { OptionList, type Option } from './OptionList'
import './reading-select.css'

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
  const trigger = useRef<HTMLButtonElement>(null)
  const { id, field, list, open, setOpen, active, setActive, expand } = useOptionMenu(
    trigger,
    options,
    value,
  )
  const search = useRef({ text: '', time: 0 })

  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      if (!field.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
    }
  }, [open, field, setOpen])

  function choose(index: number) {
    onChange(options[index].value)
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="reading-field reading-select" ref={field}>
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
          if (isListKey(event.key)) {
            event.preventDefault()
            if (open) setActive((index) => nextInList(event.key, index, options.length))
            else expand()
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
      <OptionList
        id={id}
        list={list}
        open={open}
        labelledBy={`${id}-label`}
        options={options}
        value={value}
        active={active}
        onActive={setActive}
        onChoose={choose}
      />
    </div>
  )
}
