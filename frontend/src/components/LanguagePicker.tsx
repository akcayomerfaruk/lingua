import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { features } from '../api/backend'
import type { LangRef } from '../api/languages'
import type { LanguageBrief } from '../types'
import { langName } from '../lib/langName'
import { normalizeLanguageSearch } from '../lib/languageSearch'
import SearchField from './SearchField'

export function LanguagePicker({ labelText, options, value, onChange, disabled = false, id: suppliedId, invalid, describedBy }: {
  labelText?: string; options: LanguageBrief[]; value: LangRef | null; onChange: (value: LangRef | null) => void; disabled?: boolean
  id?: string; invalid?: boolean; describedBy?: string
}) {
  const { t } = useTranslation()
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const selected = options.find(option => option.id === value?.id)
  const filtered = options.filter(option => normalizeLanguageSearch(`${langName(t, option.code, option.name)} ${option.name} ${option.native_name} ${option.code}`).includes(normalizeLanguageSearch(query)))
  const close = () => {setOpen(false);setQuery('');trigger.current?.focus({preventScroll:true})}
  const choose = (index: number) => {if (filtered[index]) {onChange({id:filtered[index].id});close()}}

  useEffect(() => {
    const menu = results.current
    const option = menu?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    if (!open || !menu || !option) return
    if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight
  }, [open, active, query])

  if (value && value.id == null) return <fieldset disabled={disabled} className="notebook-new-language" aria-describedby={describedBy}>
    <div className="notebook-new-language-heading"><span>{t('languages.addNewLanguage')}</span><button type="button" onClick={() => {
      onChange(null);requestAnimationFrame(() => trigger.current?.focus({preventScroll:true}))
    }}>{t('notebookLibrary.backToLanguages')}</button></div>
    <div className="notebook-new-language-fields">
      {(['code','name','native_name'] as const).map((key,index) => <label key={key}>
        <span className="field-label">{t(`notebookLibrary.${['languageCode','languageName','ownLanguageName'][index]}`)}{key === 'native_name' ? <span className="notebook-optional"> {t('notebookLibrary.optional')}</span> : <span aria-hidden="true"> *</span>}</span>
        <input id={index === 0 ? id : `${id}-${key}`} name={`${id}-${key}`} className="input" autoComplete="off" spellCheck={key !== 'code'}
          pattern={key === 'code' ? '[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*' : undefined} maxLength={key === 'code' ? 63 : undefined}
          required={key !== 'native_name'} aria-invalid={invalid || undefined} aria-describedby={describedBy}
          placeholder={t(`notebookLibrary.${['codeExample','nameExample','ownNameExample'][index]}`)}
          value={value[key] ?? ''} onChange={event => onChange({...value,[key]:event.target.value})}/>
      </label>)}
    </div>
  </fieldset>

  return <div className="notebook-language-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {setOpen(false);setQuery('')}
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) {event.preventDefault();event.stopPropagation();close()}
  }}>
    <button id={id} ref={trigger} type="button" disabled={disabled} className="notebook-language-trigger"
      aria-label={labelText ?? t('languages.helperLangs')} aria-expanded={open && !disabled} aria-controls={open ? `${id}-options` : undefined}
      aria-invalid={invalid || undefined} aria-describedby={describedBy}
      onClick={() => {setOpen(!open);setQuery('');setActive(0)}} onKeyDown={event => {
        if (event.key === 'ArrowDown' && !open) {event.preventDefault();setOpen(true);setActive(0)}
      }}>
      {selected ? <><span className="notebook-language-code">{selected.code}</span><span className="notebook-language-name"><strong>{langName(t,selected.code,selected.name)}</strong>{normalizeLanguageSearch(selected.native_name) !== normalizeLanguageSearch(langName(t,selected.code,selected.name)) && <small>{selected.native_name}</small>}</span></> : <span className="notebook-language-placeholder">{t('languages.selectPlaceholder')}</span>}
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d={open ? 'm4 10 4-4 4 4' : 'm4 6 4 4 4-4'}/></svg>
    </button>
    {open && !disabled && <div id={`${id}-options`} className="notebook-language-options">
      <SearchField autoFocus={matchMedia('(pointer: fine)').matches} role="combobox" aria-autocomplete="list" aria-expanded="true"
        aria-controls={`${id}-list`} aria-activedescendant={filtered[active] ? `${id}-option-${active}` : undefined}
        aria-label={t('notebookLibrary.searchLanguage')} placeholder={t('notebookLibrary.searchLanguage')} autoComplete="off" name={`${id}-search`}
        value={query} onChange={event => {setQuery(event.target.value);setActive(0)}} onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') {event.preventDefault();choose(active)}
          else if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
            event.preventDefault()
            if (filtered.length) setActive(index => event.key === 'Home' ? 0 : event.key === 'End' ? filtered.length-1 : (index+(event.key === 'ArrowDown' ? 1 : -1)+filtered.length)%filtered.length)
          }
        }}/>
      <div ref={results} id={`${id}-list`} role="listbox" aria-label={labelText ?? t('languages.helperLangs')} className="notebook-language-results">
        {filtered.map((option,index) => <button type="button" role="option" tabIndex={-1} key={option.id} id={`${id}-option-${index}`} data-index={index}
          className={index === active ? 'is-highlighted' : ''} aria-selected={option.id === value?.id}
          onPointerDown={event => event.preventDefault()} onPointerMove={() => setActive(index)} onClick={() => choose(index)}>
          <span className="notebook-language-code">{option.code}</span><span>{langName(t,option.code,option.name)}</span>{option.id === value?.id && <span aria-hidden="true">✓</span>}
        </button>)}
        {!filtered.length && <p role="status">{t('usability.noMatches')}</p>}
      </div>
      {features.customLanguages && <button type="button" className="notebook-language-add" onClick={() => {onChange({code:'',name:'',native_name:''});setOpen(false);setQuery('')}}>+ {t('languages.addNewLanguage')}</button>}
    </div>}
  </div>
}
