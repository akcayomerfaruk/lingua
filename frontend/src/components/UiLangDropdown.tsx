import {useTranslation} from 'react-i18next'
import {SUPPORTED_LANGS, setUiLang} from '../i18n'
import {useNotebookPopover} from '../hooks/useNotebookPopover'
import {NavigationIcon} from './NavigationIcon'
import {NotebookChevron} from './NotebookChevron'

const languageNames: Record<string, string> = {
  en: 'English', tr: 'Türkçe', it: 'Italiano', es: 'Español', de: 'Deutsch', fr: 'Français',
}

export function UiLangDropdown() {
  const {t, i18n} = useTranslation()
  const {open, setOpen, ref, id, onKeyDown} = useNotebookPopover()
  const current = i18n.language
  const name = languageNames[current] ?? current

  return <div ref={ref} className="ui-language" onKeyDown={onKeyDown}>
    <button type="button" onClick={() => setOpen(value => !value)} className="ui-language-trigger nav-control"
      aria-expanded={open} aria-controls={open ? id : undefined}
      aria-label={`${t('notebook.interfaceLanguage')}: ${name}`}>
      <span className="nav-control-icon"><NavigationIcon name="language"/></span>
      <span className="nav-control-label" lang={current}>{name}</span>
      <NotebookChevron />
    </button>
    {open && <div id={id} className="ui-language-panel" role="group" aria-label={t('notebook.interfaceLanguage')}>
      {SUPPORTED_LANGS.map(lang => <button type="button" key={lang} lang={lang} className="ui-language-option"
        aria-pressed={lang === current} onClick={() => {
          setUiLang(lang)
          setOpen(false)
          ref.current?.querySelector('button')?.focus({preventScroll: true})
        }}>
        <span>{languageNames[lang]}</span>
        {lang === current && <NavigationIcon name="check"/>}
      </button>)}
    </div>}
  </div>
}
