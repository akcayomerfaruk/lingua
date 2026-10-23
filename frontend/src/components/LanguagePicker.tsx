import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LangRef } from '../api/languages'
import type { LanguageBrief } from '../types'
import { langName } from '../lib/langName'
import SearchField from './SearchField'

export function LanguagePicker({ labelText, options, value, onChange }: {
  labelText?: string; options: LanguageBrief[]; value: LangRef | null; onChange: (value: LangRef | null) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const selected = options.find(option => option.id === value?.id)
  const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i')
  const filtered = options.filter(option => normalize(`${langName(t, option.code, option.name)} ${option.name} ${option.native_name} ${option.code}`).includes(normalize(query)))
  const close = () => { setOpen(false); setQuery(''); trigger.current?.focus() }

  if (value && value.id == null) return <div className="notebook-new-language">
    <div className="notebook-new-language-heading"><span>{t('languages.addNewLanguage')}</span><button type="button" onClick={() => onChange(null)}>{t('common.cancel')}</button></div>
    <div className="notebook-new-language-fields">
      {(['code', 'name', 'native_name'] as const).map((key, index) => <label key={key}>
        <span className="field-label">{t(`languages.${['code', 'name', 'nativeName'][index]}`)}</span>
        <input className="input" autoFocus={index === 0} value={value[key] ?? ''} onChange={event => onChange({ ...value, [key]: event.target.value })} />
      </label>)}
    </div>
  </div>

  return <div className="notebook-language-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) { setOpen(false); setQuery('') }
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close() }
  }}>
    <button ref={trigger} type="button" className="notebook-language-trigger" aria-label={labelText ?? t('languages.helperLangs')} aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); setQuery('') }}>
      {selected ? <><span className="notebook-language-code">{selected.code}</span><span className="notebook-language-name"><strong>{langName(t, selected.code, selected.name)}</strong><small>{selected.native_name}</small></span></> : <span className="notebook-language-placeholder">{t('languages.selectPlaceholder')}</span>}
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d={open ? 'm4 10 4-4 4 4' : 'm4 6 4 4 4-4'}/></svg>
    </button>
    {open && <div id={id} className="notebook-language-options">
      <SearchField autoFocus aria-label={labelText ?? t('languages.helperLangs')} placeholder={t('languages.selectPlaceholder')} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); if (filtered[0]) { onChange({id: filtered[0].id}); close() } }
      }}/>
      <div className="notebook-language-results">
        {filtered.map(option => <button type="button" key={option.id} aria-pressed={option.id === value?.id} onClick={() => { onChange({id: option.id}); close() }}>
          <span className="notebook-language-code">{option.code}</span><span>{langName(t, option.code, option.name)}</span>{option.id === value?.id && <span aria-hidden="true">✓</span>}
        </button>)}
        {!filtered.length && <p>{t('usability.noMatches')}</p>}
      </div>
      <button type="button" className="notebook-language-add" onClick={() => { onChange({code: '', name: '', native_name: ''}); setOpen(false); setQuery('') }}>+ {t('languages.addNewLanguage')}</button>
    </div>}
  </div>
}
