import { useTranslation } from 'react-i18next'
import { ErrorNotice } from './ErrorNotice'
import { Modal } from './Modal'

/** Asks about collected words before a text is left, or about the draft of a text not made yet. */
export function ReadingLeaveDialog({
  count = 0,
  saving = false,
  error,
  onStay,
  onLeave,
  onSave,
}: {
  /** Words and topics not saved to the notebook yet. */
  count?: number
  saving?: boolean
  error?: string
  onStay: () => void
  onLeave: () => void
  onSave?: () => void
}) {
  const { t } = useTranslation()
  const stay = (
    <button className={count ? 'btn-ghost' : 'btn-primary'} disabled={saving} onClick={onStay}>
      {t('reading.return')}
    </button>
  )
  return (
    <Modal
      title={t(count ? 'reading.unsavedTitle' : 'reliability.discardDraft')}
      onClose={() => {
        if (!saving) onStay()
      }}
      className="reading-dialog"
    >
      <p>{count ? t('reading.unsavedHint', { count }) : t('reliability.unsaved')}</p>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="reading-exit-actions">
        {count > 0 && stay}
        <button className="btn-secondary" disabled={saving} onClick={onLeave}>
          {t('reading.discardExit')}
        </button>
        {count > 0 ? (
          <button className="btn-primary" disabled={saving} onClick={onSave}>
            {t('reading.saveNotebook')}
          </button>
        ) : (
          stay
        )}
      </div>
    </Modal>
  )
}
