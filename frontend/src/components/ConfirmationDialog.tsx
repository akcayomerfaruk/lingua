import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConfirmKind } from '../hooks/useConfirm'
import { Modal } from './Modal'

export function ConfirmationDialog({
  title,
  children,
  onConfirm,
  onCancel,
  danger = false,
  busy = false,
  kind,
  confirmLabel,
  cancelLabel,
}: {
  title?: string
  children: ReactNode
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
  busy?: boolean
  kind?: ConfirmKind
  confirmLabel?: string
  cancelLabel?: string
}) {
  const { t } = useTranslation()
  const accept =
    kind === 'delete' ? 'common.delete' : kind === 'leave' ? 'library.wordDiscard' : 'common.yes'
  const cancel =
    kind === 'delete' ? 'common.cancel' : kind === 'leave' ? 'library.wordKeepEditing' : 'common.no'
  // The main button is always last: here it is the act itself, when leaving it is staying.
  const stay = (
    <button className="confirmation-cancel" disabled={busy} onClick={onCancel} autoFocus>
      {cancelLabel ?? t(cancel)}
    </button>
  )
  return (
    <Modal
      className="confirmation-dialog"
      title={title ?? t('common.confirmTitle')}
      onClose={() => {
        if (!busy) onCancel()
      }}
    >
      <div className="confirmation-message">{children}</div>
      <div className={`confirmation-actions ${kind === 'leave' ? 'is-leaving' : ''}`}>
        {kind !== 'leave' && stay}
        <button
          className={`confirmation-accept ${danger || kind === 'delete' ? 'is-danger' : ''}`}
          disabled={busy}
          onClick={onConfirm}
        >
          {confirmLabel ?? t(accept)}
        </button>
        {kind === 'leave' && stay}
      </div>
    </Modal>
  )
}
