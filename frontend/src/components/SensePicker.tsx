import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceCards } from './ChoiceCards'
import { Modal } from './Modal'
import { SpellingCorrection } from './SpellingCorrection'

export interface Sense {
  meaning: string
  part?: string
}

/** The meanings a word may have, for the user to say which one is wanted. */
export function SenseCards({
  senses,
  value,
  onChange,
}: {
  senses: Sense[]
  value: number | null
  onChange: (index: number) => void
}) {
  const { t } = useTranslation()
  return (
    <ChoiceCards
      label={t('words.suggestPickSense')}
      value={value === null ? null : String(value)}
      onChange={(index) => onChange(Number(index))}
      choices={senses.map(({ meaning, part }, index) => ({
        value: String(index),
        title: meaning,
        hint: part
          ? t(`words.partsOfSpeech.${part}`, { defaultValue: part })
          : t('words.suggestSenseUnknownPos'),
      }))}
    />
  )
}

/** Asks which meaning is wanted, and first whether the word was meant at all if it is misspelled. */
export function SensePicker({
  term,
  correction,
  lang,
  senses,
  onClose,
  onChoose,
}: {
  term: string
  /** The right spelling; the meanings are then those of this word. */
  correction?: string | null
  lang?: string
  senses: Sense[]
  onClose: () => void
  onChoose: (index: number) => void
}) {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState(0)
  return (
    <Modal
      title={t(correction ? 'words.didYouMean' : 'words.suggestPickSense')}
      subtitle={correction ? undefined : term}
      onClose={onClose}
      maxWidth="max-w-lg"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t(correction ? 'words.keepMine' : 'common.cancel')}
          </button>
          <button type="button" className="btn-primary" onClick={() => onChoose(chosen)}>
            {t('words.useSense')}
          </button>
        </>
      }
    >
      <div className="dialog-stack">
        {correction && (
          <>
            <SpellingCorrection from={term} to={correction} lang={lang} />
            <p className="book-kicker">{t('words.suggestPickSense')}</p>
          </>
        )}
        <SenseCards senses={senses} value={chosen} onChange={setChosen} />
      </div>
    </Modal>
  )
}
