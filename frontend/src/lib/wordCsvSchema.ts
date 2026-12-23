import type { TFunction } from 'i18next'

import { SUPPORTED_LANGS } from '../i18n'
import { langName } from './langName'
import type { LanguageBrief } from '../types'

export interface WordCsvSchema {
  headers: string[]
  meaningLangs: LanguageBrief[]
  aliases: string[][]
}

// Localized export headers also identify import fields and their languages.
export function buildWordCsvSchema(
  t: TFunction,
  nativeLang: LanguageBrief | null,
  helperLangs: LanguageBrief[],
  targetLang: LanguageBrief | null = null,
  includeAliases = true,
): WordCsvSchema {
  const meaningLangs: LanguageBrief[] = nativeLang ? [nativeLang, ...helperLangs] : []
  const nativeDisplay = nativeLang ? langName(t, nativeLang.code, nativeLang.native_name) : ''
  const targetDisplay = targetLang ? langName(t, targetLang.code, targetLang.native_name) : ''
  const f = (k: string) => t(`words.fields.${k}`)

  const meaningHeaders = meaningLangs.map((lang, i) =>
    i === 0 ? t('words.meaningIn', { lang: nativeDisplay }) : langName(t, lang.code, lang.name),
  )

  const headerTerm = f('term')
  const headerPos = f('part_of_speech')
  const headerLevel = f('level')
  const headerPhonetic = f('phonetic')
  const headerReading = t('words.readingIn', { lang: nativeDisplay })
  const headerPronunciationNote = t('words.pronunciationNoteIn', { lang: nativeDisplay })
  const headerDefinition = t('words.definitionIn', { lang: targetDisplay })
  const headerSynonyms = f('synonyms')
  const headerAntonyms = f('antonyms')
  const headerWordFamily = f('wordFamily')
  const headerExample = f('example_sentence')
  const headerTranslation = t('words.translationIn', { lang: nativeDisplay })

  // Export is content-only; learning progress and labels are not part of this word CSV.
  const headers = [
    headerTerm,
    headerPos,
    headerLevel,
    headerPhonetic,
    headerReading,
    headerPronunciationNote,
    ...meaningHeaders,
    headerDefinition,
    headerSynonyms,
    headerAntonyms,
    headerWordFamily,
    headerExample,
    headerTranslation,
  ]

  const aliases = headers.map((header) => [header])
  if (includeAliases) {
    for (const lng of SUPPORTED_LANGS) {
      const translated = ((key: string, options?: object) =>
        t(key, { ...options, lng })) as TFunction
      buildWordCsvSchema(translated, nativeLang, helperLangs, targetLang, false).headers.forEach(
        (header, index) => aliases[index].push(header),
      )
    }
  }
  return { headers, meaningLangs, aliases }
}
