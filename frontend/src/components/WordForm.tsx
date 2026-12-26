import { EntryPreview } from './EntryPreview'
import { SensePicker } from './SensePicker'
import { NotebookChevron } from './NotebookChevron'
import { EntryLabelPicker } from './EntryLabelPicker'
import { useDraftGuard } from '../hooks/useDraftGuard'
import { SuggestionField } from './SuggestionField'
import { applySuggestion, restoreValues, type AppliedSuggestion } from '../lib/suggestedValues'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { wordsApi, type WordInput } from '../api/words'
import { langName } from '../lib/langName'
import type { Label, LanguageBrief, WordLevel } from '../types'
import { SearchableSelect } from './SearchableSelect'
import { PARTS_OF_SPEECH, WORD_LEVELS } from '../lib/wordOptions'

// AI onerisinin ortak sekli — kelimenin TEK bir anlami/duyusu. Kelimenin >1
// yaygin anlami olabilecegi icin (play=oyun/oynamak) oneri her zaman bu sekilden
// bir LISTE olarak gelir; kullanici birini secer.
interface NormalizedSuggestion {
  phonetic?: string
  phonetic_native?: string
  pronunciation_note_native?: string
  part_of_speech?: string
  level?: WordLevel
  definition_target?: string
  example_sentence?: string
  example_translation?: string
  synonyms?: string
  antonyms?: string
  word_family?: string
  meaningsById: Record<number, string>
}

// Anlam disindaki sabit alanlar. Anlam alanlari kursun dillerine gore uretilir.
type ScalarField =
  | 'term'
  | 'part_of_speech'
  | 'level'
  | 'phonetic'
  | 'phonetic_native'
  | 'pronunciation_note_native'
  | 'definition_target'
  | 'example_sentence'
  | 'example_translation'
  | 'synonyms'
  | 'antonyms'
  | 'word_family'

type ScalarValues = Record<ScalarField, string>

function PosCombobox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  return (
    <SearchableSelect
      label={t('words.fields.part_of_speech')}
      value={value}
      onChange={onChange}
      options={[
        { value: '', label: t('common.notSelected') },
        ...PARTS_OF_SPEECH.map((pos) => ({ value: pos, label: t(`words.partsOfSpeech.${pos}`) })),
      ]}
    />
  )
}

/** The closed row names what is inside; the hint goes away once the fields are open. */
export function QuickAddMoreLabel({ hint }: { hint: string }) {
  const { t } = useTranslation()
  return (
    <>
      <span>{t('quickAdd.more')}</span>
      <small>{hint}</small>
    </>
  )
}

export function LevelCombobox({
  value,
  onChange,
}: {
  value: string
  onChange: (v: string) => void
}) {
  const { t } = useTranslation()
  return (
    <SearchableSelect
      label={t('words.fields.level')}
      value={value}
      onChange={onChange}
      options={[
        { value: '', label: t('common.notSelected') },
        ...WORD_LEVELS.map((level) => ({ value: level, label: level })),
      ]}
    />
  )
}

function emptyScalars(): ScalarValues {
  return {
    term: '',
    part_of_speech: '',
    level: '',
    phonetic: '',
    phonetic_native: '',
    pronunciation_note_native: '',
    definition_target: '',
    example_sentence: '',
    example_translation: '',
    synonyms: '',
    antonyms: '',
    word_family: '',
  }
}

export function WordForm({
  initial,
  courseId,
  nativeLang,
  helperLangs,
  targetLang,
  title,
  submitLabel,
  submitting,
  bare,
  formId,
  hideActions,
  showStartLearning,
  quickAdd = false,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<WordInput> & { labels?: Label[] }
  // Kurs id'si: AI onerisi (backend) icin gerekir.
  courseId: number
  nativeLang: LanguageBrief
  helperLangs: LanguageBrief[]
  targetLang: LanguageBrief
  title?: string
  submitLabel: string
  submitting?: boolean
  bare?: boolean
  formId?: string
  hideActions?: boolean
  // Sadece ekleme akisinda: "ogrenmeye basla" anahtari gosterilir.
  showStartLearning?: boolean
  quickAdd?: boolean
  onSubmit: (data: WordInput, startLearning: boolean) => void
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const [showSubmitting, setShowSubmitting] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(
      () => setShowSubmitting(Boolean(submitting)),
      submitting ? 150 : 0,
    )
    return () => window.clearTimeout(timer)
  }, [submitting])

  // Anlam alanlari: once ana dil, sonra yardimci diller.
  const meaningLangs: LanguageBrief[] = [nativeLang, ...helperLangs]

  const [scalars, setScalars] = useState<ScalarValues>(() => {
    const s = emptyScalars()
    if (initial) {
      for (const k of Object.keys(s) as ScalarField[]) {
        s[k] = (initial[k] as string | null | undefined) ?? ''
      }
    }
    return s
  })

  // Anlam degerleri language_id -> metin.
  const [meanings, setMeanings] = useState<Record<number, string>>(() => {
    const m: Record<number, string> = {}
    for (const lang of meaningLangs) {
      m[lang.id] = initial?.meanings?.find((x) => x.language_id === lang.id)?.value ?? ''
    }
    return m
  })

  // The record can be refetched while the form is open; the save must name the one it started from.
  const [version] = useState(initial?.version)
  const [labelIds, setLabelIds] = useState<number[]>(
    initial?.labels?.map((label) => label.id) ?? initial?.label_ids ?? [],
  )
  const editRevision = useRef(0)
  const [startLearning, setStartLearning] = useState(false)
  useDraftGuard({ scalars, meanings, labelIds: [...labelIds].sort((a, b) => a - b), startLearning })
  const [suggesting, setSuggesting] = useState(false)
  const [aiError, setAiError] = useState<unknown>(null)
  // Kelimenin >1 yaygin anlami varsa ya da yazimi yanlissa secim paneli icin bekleyen liste.
  const [senseChoices, setSenseChoices] = useState<{
    correction: string | null
    senses: NormalizedSuggestion[]
  } | null>(null)
  const [applied, setApplied] = useState<AppliedSuggestion>()

  function setScalar(name: ScalarField, value: string) {
    editRevision.current += 1
    setSenseChoices(null)
    setScalars((v) => ({ ...v, [name]: value }))
  }

  function formatText(text: string | undefined, isSentence: boolean): string | undefined {
    if (!text) return text
    let t = text.trim()
    if (!t) return t
    t = t.charAt(0).toUpperCase() + t.slice(1)
    if (isSentence && !/[.!?]$/.test(t)) {
      t += '.'
    }
    return t
  }

  // A meaning shares the list of values with the other fields, under its language.
  const meaningKey = (id: number) => `meaning:${id}`
  const formValues = () => ({
    ...scalars,
    ...Object.fromEntries(meaningLangs.map(({ id }) => [meaningKey(id), meanings[id] ?? ''])),
  })
  function showValues(values: Record<string, string>) {
    setScalars(
      (current) =>
        Object.fromEntries(Object.keys(current).map((key) => [key, values[key]])) as ScalarValues,
    )
    setMeanings(Object.fromEntries(meaningLangs.map(({ id }) => [id, values[meaningKey(id)]])))
  }

  function fill(s: NormalizedSuggestion, term: string) {
    const next = applySuggestion(
      // Words are kept in lower case.
      {
        ...formValues(),
        term: scalars.term.trim().toLowerCase() === term ? term : scalars.term,
      },
      {
        term,
        phonetic: s.phonetic,
        phonetic_native: s.phonetic_native,
        pronunciation_note_native: formatText(s.pronunciation_note_native, true),
        part_of_speech: s.part_of_speech,
        level: s.level,
        definition_target: formatText(s.definition_target, true),
        example_sentence: formatText(s.example_sentence, true),
        example_translation: formatText(s.example_translation, true),
        synonyms: s.synonyms,
        antonyms: s.antonyms,
        word_family: s.word_family,
        ...Object.fromEntries(
          meaningLangs.map(({ id }) => [meaningKey(id), formatText(s.meaningsById[id], false)]),
        ),
      },
      applied,
    )
    showValues(next.values)
    setApplied(next.applied)
  }

  // Fetch the details for the chosen sense before applying the suggestion.
  async function chooseSense(s: NormalizedSuggestion, term: string) {
    const revision = editRevision.current
    setSenseChoices(null)
    setSuggesting(true)
    setAiError(null)
    try {
      const details = await wordsApi.suggestDetails(courseId, {
        term,
        part_of_speech: s.part_of_speech,
        meaning: s.meaningsById[nativeLang.id] || Object.values(s.meaningsById)[0] || '',
      })
      if (revision !== editRevision.current) return
      fill(
        {
          ...s,
          part_of_speech: details.part_of_speech ?? s.part_of_speech,
          phonetic: details.phonetic ?? undefined,
          phonetic_native: details.phonetic_native ?? undefined,
          pronunciation_note_native: details.pronunciation_note_native ?? undefined,
          level: details.level ?? undefined,
          definition_target: details.definition_target ?? undefined,
          example_sentence: details.example_sentence ?? undefined,
          example_translation: details.example_translation ?? undefined,
          synonyms: details.synonyms ?? undefined,
          antonyms: details.antonyms ?? undefined,
          word_family: details.word_family ?? undefined,
        },
        term.toLowerCase(),
      )
    } catch (e) {
      setAiError(e)
    } finally {
      setSuggesting(false)
    }
  }

  // ✨ Oneri: AI (backend/Gemini, tum alanlar + tum diller + en fazla 5
  // yaygin anlam). Kelimenin tek anlami varsa dogrudan uygulanir;
  // birden fazlaysa kullanici secer (orn. "play" -> isim/oyun ya da fiil/oynamak).
  async function suggest() {
    const term = scalars.term.trim()
    if (!term || suggesting) return
    const revision = editRevision.current
    setSuggesting(true)
    setAiError(null)
    setSenseChoices(null)

    try {
      const ai = await wordsApi.suggest(courseId, term)
      if (revision !== editRevision.current) {
        setSuggesting(false)
        return
      }
      const senses: NormalizedSuggestion[] = ai.senses.map((sense) => ({
        part_of_speech: sense.part_of_speech ?? undefined,
        meaningsById: sense.meanings ?? {},
      }))
      const correction = ai.corrected_term ?? null
      if (senses.length === 1 && !correction) {
        await chooseSense(senses[0], term)
      } else if (senses.length) {
        setSenseChoices({ correction, senses })
        setSuggesting(false)
      } else {
        throw new Error('No AI senses')
      }
      return
    } catch (e) {
      setAiError(e)
    }
    setSuggesting(false)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!scalars.term.trim() || !meanings[nativeLang.id]?.trim()) return
    const payload: WordInput = { term: scalars.term.trim(), label_ids: labelIds, version }
    const scalarKeys: Exclude<ScalarField, 'term' | 'level'>[] = [
      'part_of_speech',
      'phonetic',
      'phonetic_native',
      'pronunciation_note_native',
      'definition_target',
      'example_sentence',
      'example_translation',
      'synonyms',
      'antonyms',
      'word_family',
    ]
    for (const k of scalarKeys) payload[k] = scalars[k].trim() || null
    payload.level = WORD_LEVELS.includes(scalars.level as WordLevel)
      ? (scalars.level as WordLevel)
      : null
    payload.meanings = meaningLangs.map((lang) => ({
      language_id: lang.id,
      value: (meanings[lang.id] ?? '').trim() || null,
    }))
    onSubmit(payload, startLearning)
  }

  const nativeDisplay = langName(t, nativeLang.code, nativeLang.native_name)
  const targetDisplay = langName(t, targetLang.code, targetLang.native_name)

  function meaningLabel(lang: LanguageBrief, isNative: boolean): string {
    return isNative
      ? t('words.meaningIn', { lang: nativeDisplay })
      : langName(t, lang.code, lang.name)
  }

  const meaningFields = meaningLangs.map((lang, i) => (
    <label key={lang.id} className={`block ${i === 0 ? 'sm:col-span-6' : 'sm:col-span-3'}`}>
      <span className="field-label">
        {meaningLabel(lang, i === 0)}
        {i === 0 && <span className="text-sage-500"> *</span>}
      </span>
      <input
        value={meanings[lang.id] ?? ''}
        required={i === 0}
        pattern={i === 0 ? '.*\\S.*' : undefined}
        onChange={(e) => setMeanings((current) => ({ ...current, [lang.id]: e.target.value }))}
        className="input"
      />
    </label>
  ))
  const definitionField = (
    <label className="block sm:col-span-6">
      <span className="field-label">{t('words.definitionIn', { lang: targetDisplay })}</span>
      <textarea
        value={scalars.definition_target}
        onChange={(e) => setScalar('definition_target', e.target.value)}
        rows={2}
        className="input resize-none overflow-y-auto"
      />
    </label>
  )
  const basicFields = (
    <>
      {title && <h2 className="mb-4 font-semibold text-slate-800">{title}</h2>}
      <section className="entry-form-section">
        {!quickAdd && <h3>{t('editor.basics')}</h3>}
        <div className="grid gap-4 sm:grid-cols-6">
          <SuggestionField
            label={t('words.fields.term')}
            input={{
              value: scalars.term,
              onChange: (e) => setScalar('term', e.target.value),
              ...(quickAdd && { 'data-quick-add-first': true }),
            }}
            busy={suggesting}
            error={aiError}
            onSuggest={() => void suggest()}
            onRestore={
              applied && Object.keys(applied.replaced).length
                ? () => {
                    showValues(restoreValues(formValues(), applied))
                    setApplied(undefined)
                  }
                : undefined
            }
          />
          {/* Anlamlar: ana dil + yardimci diller */}
          {quickAdd ? meaningFields[0] : meaningFields}
          {!quickAdd && definitionField}
        </div>
        {showStartLearning && (
          <label className="entry-form-check">
            <input
              type="checkbox"
              checked={startLearning}
              onChange={(e) => setStartLearning(e.target.checked)}
            />
            {t('words.fields.startLearning')}
          </label>
        )}
      </section>
    </>
  )
  const advancedFields = (
    <>
      {quickAdd && (
        <section className="entry-form-section">
          <div className="grid gap-4 sm:grid-cols-6">
            {meaningFields.slice(1)}
            {definitionField}
          </div>
        </section>
      )}
      <section className="entry-form-section">
        <h3>{t('editor.classification')}</h3>
        <div className="grid gap-4 sm:grid-cols-6">
          <div className="block sm:col-span-3">
            <span className="field-label cursor-default">{t('words.fields.part_of_speech')}</span>
            <PosCombobox
              value={scalars.part_of_speech}
              onChange={(v) => setScalar('part_of_speech', v)}
            />
          </div>
          <div className="block sm:col-span-3">
            <span className="field-label">{t('words.fields.level')}</span>
            <LevelCombobox value={scalars.level} onChange={(v) => setScalar('level', v)} />
          </div>
        </div>
        <EntryLabelPicker
          courseId={courseId}
          scope="word"
          value={labelIds}
          onChange={setLabelIds}
        />
      </section>
      <section className="entry-form-section">
        <h3>{t('editor.examples')}</h3>
        <div className="grid gap-4 sm:grid-cols-6">
          <label className="block sm:col-span-6">
            <span className="field-label">{t('words.fields.example_sentence')}</span>
            <textarea
              value={scalars.example_sentence}
              onChange={(e) => setScalar('example_sentence', e.target.value)}
              rows={2}
              className="input resize-none overflow-y-auto"
            />
          </label>
          <label className="block sm:col-span-6">
            <span className="field-label">{t('words.translationIn', { lang: nativeDisplay })}</span>
            <textarea
              value={scalars.example_translation}
              onChange={(e) => setScalar('example_translation', e.target.value)}
              rows={2}
              className="input resize-none overflow-y-auto"
            />
          </label>
        </div>
      </section>
      <details className="entry-form-disclosure">
        <summary>
          {t('detail.pronunciation')}
          <NotebookChevron />
        </summary>
        <div className="grid gap-4 sm:grid-cols-6">
          {' '}
          {/* Okunuslar */}
          <label className="block sm:col-span-3">
            <span className="field-label">{t('words.fields.phonetic')}</span>
            <input
              value={scalars.phonetic}
              onChange={(e) => setScalar('phonetic', e.target.value)}
              className="input"
            />
          </label>
          <label className="block sm:col-span-3">
            <span className="field-label">{t('words.readingIn', { lang: nativeDisplay })}</span>
            <input
              value={scalars.phonetic_native}
              onChange={(e) => setScalar('phonetic_native', e.target.value)}
              className="input"
            />
          </label>
          <label className="block sm:col-span-6">
            <span className="field-label">{t('words.fields.pronunciationNote')}</span>
            <textarea
              value={scalars.pronunciation_note_native}
              onChange={(e) => setScalar('pronunciation_note_native', e.target.value)}
              rows={2}
              className="input resize-none overflow-y-auto"
            />
          </label>
        </div>
      </details>
      <details className="entry-form-disclosure">
        <summary>
          {t('library.wordRelations')}
          <NotebookChevron />
        </summary>
        <div className="grid gap-4 sm:grid-cols-6">
          {/* Es anlam / Zit anlam */}
          <label className="block sm:col-span-3">
            <span className="field-label">{t('words.fields.synonyms')}</span>
            <input
              value={scalars.synonyms}
              onChange={(e) => setScalar('synonyms', e.target.value)}
              className="input"
            />
          </label>
          <label className="block sm:col-span-3">
            <span className="field-label">{t('words.fields.antonyms')}</span>
            <input
              value={scalars.antonyms}
              onChange={(e) => setScalar('antonyms', e.target.value)}
              className="input"
            />
          </label>

          <label className="block sm:col-span-6">
            <span className="field-label">{t('words.fields.wordFamily')}</span>
            <textarea
              value={scalars.word_family}
              onChange={(e) => setScalar('word_family', e.target.value)}
              rows={5}
              className="input resize-none overflow-y-auto"
            />
          </label>
        </div>
      </details>
    </>
  )
  const inner = (
    <>
      {basicFields}
      {quickAdd ? (
        <details className="entry-form-disclosure quick-add-more">
          <summary>
            <QuickAddMoreLabel hint={t('quickAdd.moreWord')} />
            <NotebookChevron />
          </summary>
          <div>{advancedFields}</div>
        </details>
      ) : (
        advancedFields
      )}
      {!hideActions && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary relative overflow-hidden"
          >
            <span className="transition-opacity">
              {showSubmitting ? t(initial ? 'common.saving' : 'common.adding') : submitLabel}
            </span>
            {showSubmitting && (
              <span className="button-loading-track" aria-hidden="true">
                <span className="button-loading-line" />
              </span>
            )}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className="btn-ghost">
              {t('common.cancel')}
            </button>
          )}
        </div>
      )}
    </>
  )

  return (
    <>
      {bare ? (
        <div className="entry-form-layout">
          <form
            onChangeCapture={() => {
              editRevision.current += 1
              setSenseChoices(null)
            }}
            id={formId}
            onSubmit={submit}
            className="entry-form"
          >
            {inner}
          </form>
          <EntryPreview
            title={scalars.term}
            emptyTitle={t('words.fields.term')}
            lang={targetLang.code}
            phonetic={[scalars.phonetic, scalars.phonetic_native].filter(Boolean).join(' · ')}
            text={meanings[nativeLang.id] ?? ''}
            emptyText={t('words.meaningIn', { lang: nativeDisplay })}
            textLang={nativeLang.code}
            level={scalars.level}
            type={
              scalars.part_of_speech &&
              t(`words.partsOfSpeech.${scalars.part_of_speech}`, {
                defaultValue: scalars.part_of_speech,
              })
            }
            scope="word"
            courseId={courseId}
            labelIds={labelIds}
          />
        </div>
      ) : (
        <form
          onChangeCapture={() => {
            editRevision.current += 1
            setSenseChoices(null)
          }}
          id={formId}
          onSubmit={submit}
          className="card p-5 entry-form"
        >
          {inner}
        </form>
      )}
      {senseChoices && (
        <SensePicker
          term={scalars.term.trim()}
          correction={senseChoices.correction}
          lang={targetLang?.code}
          senses={senseChoices.senses.map((sense) => ({
            meaning:
              sense.meaningsById[nativeLang.id] ??
              Object.values(sense.meaningsById)[0] ??
              scalars.term,
            part: sense.part_of_speech,
          }))}
          onClose={() => setSenseChoices(null)}
          onChoose={(index) =>
            void chooseSense(
              senseChoices.senses[index],
              senseChoices.correction ?? scalars.term.trim(),
            )
          }
        />
      )}
    </>
  )
}
