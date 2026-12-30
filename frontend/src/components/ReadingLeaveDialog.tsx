import { useTranslation } from 'react-i18next'
import { Modal } from './Modal'

/** Asks about the draft of a text not made yet. */
export function ReadingLeaveDialog({
  onStay,
  onLeave,
}: {
  onStay: () => void
  onLeave: () => void
}) {
  const { t } = useTranslation()
  return (
    <Modal title={t('reliability.discardDraft')} onClose={onStay} className="reading-dialog">
      <p>{t('reliability.unsaved')}</p>
      <div className="reading-exit-actions">
        <button className="btn-secondary" onClick={onLeave}>
          {t('reading.discardExit')}
        </button>
        <button className="btn-primary" onClick={onStay}>
          {t('reading.return')}
        </button>
      </div>
    </Modal>
  )
}
