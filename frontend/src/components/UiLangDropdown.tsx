import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGS, setUiLang } from '../i18n'
import { NavigationIcon } from './NavigationIcon'
import { MenuOption, NotebookMenu } from './NotebookMenu'

const languageNames: Record<string, string> = {
  en: 'English',
  tr: 'Türkçe',
  it: 'Italiano',
  es: 'Español',
  de: 'Deutsch',
  fr: 'Français',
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
      {(close) =>
        SUPPORTED_LANGS.map((lang) => (
          <MenuOption
            key={lang}
            lang={lang}
            selected={lang === current}
            onSelect={() => {
              close()
              setUiLang(lang)
            }}
          >
            {languageNames[lang]}
          </MenuOption>
        ))
      }
    </NotebookMenu>
  )
}
