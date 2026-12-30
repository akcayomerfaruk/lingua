import type { TFunction } from 'i18next'

// The name of a language of the catalogue in the interface language;
// any other code keeps the name it came with.
export function langName(t: TFunction, code: string, fallback: string): string {
  return t(`langNames.${code}`, { defaultValue: fallback }) as string
}

/** The name inside a sentence: Italian, Spanish and French write languages in lower case. */
export function langNameWithin(t: TFunction, code: string, uiLang: string): string {
  const name = langName(t, code, code)
  return ['it', 'es', 'fr'].includes(uiLang) ? name.toLocaleLowerCase(uiLang) : name
}
