import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import en from './en.json'
import type { BackendModule } from 'i18next'
const loaders = {
  tr: () => import('./tr.json'),
  it: () => import('./it.json'),
  es: () => import('./es.json'),
  de: () => import('./de.json'),
  fr: () => import('./fr.json'),
}
const backend: BackendModule = {
  type: 'backend',
  init() {},
  read(language, _namespace, callback) {
    const load = loaders[language as keyof typeof loaders]
    if (!load) {
      callback(null, en)
      return
    }
    load()
      .then((value) => callback(null, value.default))
      .catch((error) => callback(error, false))
  },
}

export const SUPPORTED_LANGS = ['en', 'tr', 'it', 'es', 'de', 'fr'] as const
export type UiLang = (typeof SUPPORTED_LANGS)[number]

const STORAGE_KEY = 'vocafolio.uiLang'

function initialLang(): UiLang {
  const saved = localStorage.getItem(STORAGE_KEY)
  const supported = (lang: string | null) => SUPPORTED_LANGS.find((item) => item === lang)
  // Until the user picks a language, follow the browser's own order of preference.
  const preferred = navigator.languages.map((tag) => supported(tag.toLowerCase().split('-')[0]))
  return supported(saved) ?? preferred.find((lang) => lang !== undefined) ?? 'en'
}

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language
})

export const i18nReady = i18n
  .use(backend)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en } },
    partialBundledLanguages: true,
    lng: initialLang(),
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  })

export function setUiLang(lang: UiLang) {
  localStorage.setItem(STORAGE_KEY, lang)
  i18n.changeLanguage(lang)
}

export default i18n
