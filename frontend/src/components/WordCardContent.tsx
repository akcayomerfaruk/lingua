import { useTranslation } from 'react-i18next'
import { langName } from '../lib/langName'
import type { LanguageBrief, Word } from '../types'
import { SpeakButton } from './SpeakButton'

export function WordCardContent({
  word,
  orderedMeanings,
  revealed,
  langCode,
  meaningLangs,
  targetLang,
}: {
  word: Word
  orderedMeanings: string[]
  revealed: boolean
  langCode?: string
  meaningLangs?: LanguageBrief[]
  targetLang?: LanguageBrief
}) {
  const { t } = useTranslation()
  const meanings = (meaningLangs ?? []).flatMap((lang) => {
    const value = word.meanings.find((meaning) => meaning.language_id === lang.id)?.value
    return value?.trim() ? [{ lang, value }] : []
  })
  return (
    <article className="word-entry">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="word-entry-title">{word.term}</h2>
        {langCode && <SpeakButton text={word.term} langCode={langCode} />}
      </div>
      {(word.phonetic || word.phonetic_native) && (
        <p className="mt-2 text-sm text-slate-500">
          {[word.phonetic, word.phonetic_native].filter(Boolean).join(' · ')}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {word.part_of_speech && (
          <span>
            {t(`words.partsOfSpeech.${word.part_of_speech}`, { defaultValue: word.part_of_speech })}
          </span>
        )}
        {word.level && (
          <span className="notebook-entry-chip border border-slate-200">{word.level}</span>
        )}
      </div>
      {revealed && (
        <div className="mt-6">
          {(meanings.length > 0 || orderedMeanings.length > 0) && (
            <section className="word-entry-section space-y-4">
              {meanings.length ? (
                meanings.map(({ lang, value }) => (
                  <div key={lang.id}>
                    <span className="word-entry-label">
                      {t('words.meaningIn', {
                        lang: langName(t, lang.code, lang.native_name || lang.name),
                      })}
                    </span>
                    <p className="text-base leading-relaxed text-slate-800">{value}</p>
                  </div>
                ))
              ) : (
                <div>
                  <span className="word-entry-label">{t('words.fields.meaning')}</span>
                  <p className="text-base leading-relaxed">{orderedMeanings.join(' · ')}</p>
                </div>
              )}
            </section>
          )}
          {word.definition_target && (
            <section className="word-entry-section">
              <span className="word-entry-label">
                {targetLang
                  ? t('words.definitionIn', {
                      lang: langName(t, targetLang.code, targetLang.native_name || targetLang.name),
                    })
                  : t('words.fields.definition')}
              </span>
              <p className="text-sm leading-relaxed text-slate-700">{word.definition_target}</p>
            </section>
          )}
          {word.example_sentence && (
            <section className="word-entry-section">
              <span className="word-entry-label">{t('words.fields.example_sentence')}</span>
              <p className="word-entry-example">{word.example_sentence}</p>
              {word.example_translation && (
                <p className="mt-2 text-sm leading-relaxed text-slate-500">
                  {word.example_translation}
                </p>
              )}
            </section>
          )}
          {word.pronunciation_note_native && (
            <section className="word-entry-section">
              <span className="word-entry-label">{t('words.fields.pronunciationNote')}</span>
              <p className="text-sm leading-relaxed text-slate-600">
                {word.pronunciation_note_native}
              </p>
            </section>
          )}
          {(word.synonyms || word.antonyms) && (
            <section className="word-entry-section grid grid-cols-1 gap-4 sm:grid-cols-2">
              {word.synonyms && (
                <div>
                  <span className="word-entry-label">{t('words.fields.synonyms')}</span>
                  <p className="text-sm text-slate-700">{word.synonyms}</p>
                </div>
              )}
              {word.antonyms && (
                <div>
                  <span className="word-entry-label">{t('words.fields.antonyms')}</span>
                  <p className="text-sm text-slate-700">{word.antonyms}</p>
                </div>
              )}
            </section>
          )}
          {word.word_family && (
            <section className="word-entry-section">
              <span className="word-entry-label">{t('words.fields.wordFamily')}</span>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {word.word_family}
              </p>
            </section>
          )}
        </div>
      )}
    </article>
  )
}
