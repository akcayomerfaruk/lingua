import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from './Modal'

export function ConfirmationDialog({title, children, onConfirm, onCancel, danger = false, busy = false, confirmLabel, cancelLabel}: {
  title?: string; children: ReactNode; onConfirm: () => void; onCancel: () => void; danger?: boolean; busy?: boolean
  confirmLabel?: string; cancelLabel?: string
}) {
  const {t} = useTranslation()
  return <Modal className="confirmation-dialog" title={title ?? t('common.confirmTitle')} onClose={() => {if (!busy) onCancel()}}>
    <div className="confirmation-message">{children}</div>
    <div className="confirmation-actions">
      <button className={`confirmation-accept ${danger ? 'is-danger' : ''}`} disabled={busy} onClick={onConfirm}>{confirmLabel ?? t('common.yes')}</button>
      <button className="confirmation-cancel" disabled={busy} onClick={onCancel} autoFocus>{cancelLabel ?? t('common.no')}</button>
    </div>
  </Modal>
}
