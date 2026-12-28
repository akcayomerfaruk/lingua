import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGS, setUiLang } from '../i18n'
import { NavigationIcon } from './NavigationIcon'
import { NotebookChevron } from './NotebookChevron'
import { MenuOption, NotebookMenu } from './NotebookMenu'
import { SmoothHeight } from './SmoothHeight'

const languageNames: Record<string, string> = {
  en: 'English',
  tr: 'Türkçe',
  it: 'Italiano',
  es: 'Español',
  de: 'Deutsch',
  fr: 'Français',
}

function UiLangOptions({ onPick }: { onPick: () => void }) {
  const { i18n } = useTranslation()
  return SUPPORTED_LANGS.map((lang) => (
    <MenuOption
      key={lang}
      lang={lang}
      selected={lang === i18n.language}
      onSelect={() => {
        onPick()
        setUiLang(lang)
      }}
    >
      {languageNames[lang]}
    </MenuOption>
  ))
}

/** On a phone the language is a line of the account menu; its choices open below it. */
export function UiLangMenuItem({ onPick }: { onPick: () => void }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const current = i18n.language
  return (
    <section className="menu-group">
      <button
        type="button"
        className="menu-option"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <NavigationIcon name="language" />
        <span>{t('notebook.interfaceLanguage')}</span>
        <small lang={current}>{languageNames[current] ?? current}</small>
        <NotebookChevron />
      </button>
      <SmoothHeight open={open}>
        <UiLangOptions onPick={onPick} />
      </SmoothHeight>
    </section>
  )
}

export function UiLangDropdown() {
  const { t, i18n } = useTranslation()
  const current = i18n.language
  const name = languageNames[current] ?? current

  return (
    <NotebookMenu
      className="ui-language"
      triggerClass="ui-language-trigger nav-control"
      label={`${t('notebook.interfaceLanguage')}: ${name}`}
      panelLabel={t('notebook.interfaceLanguage')}
      trigger={
        <>
          <span className="nav-control-icon">
            <NavigationIcon name="language" />
          </span>
          <span className="nav-control-label" lang={current}>
            {name}
          </span>
        </>
      }
    >
      {(close) => <UiLangOptions onPick={close} />}
    </NotebookMenu>
  )
}
