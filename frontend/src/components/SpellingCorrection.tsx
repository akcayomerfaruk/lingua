import { useTranslation } from 'react-i18next'
import { Modal } from './Modal'

/** A word or title as the user typed it and as it is spelled. */
export function SpellingCorrection({
  from,
  to,
  lang,
}: {
  from: string
  to: string
  lang?: string
}) {
  return (
    <p className="spelling-correction" lang={lang} dir="auto">
      <del>{from}</del>
      <span aria-hidden="true">→</span>
      <ins>{to}</ins>
    </p>
  )
}

/** Asks before a title is changed. */
export function SpellingQuestion({
  from,
  to,
  onKeep,
  onAccept,
}: {
  from: string
  to: string
  onKeep: () => void
  onAccept: () => void
}) {
  const { t } = useTranslation()
  return (
    <Modal
      title={t('words.didYouMean')}
      onClose={onKeep}
      maxWidth="max-w-lg"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onKeep}>
            {t('words.keepMine')}
          </button>
          <button type="button" className="btn-primary" onClick={onAccept}>
            {t('topics.fixTitle')}
          </button>
        </>
      }
    >
      <SpellingCorrection from={from} to={to} />
    </Modal>
  )
}
