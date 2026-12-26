import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConfirmKind, ConfirmOptions } from '../hooks/useConfirm'
import { ChoiceCards } from './ChoiceCards'
import { Modal } from './Modal'

export function ConfirmationDialog({
  title,
  children,
  onConfirm,
  onCancel,
  onSave,
  entry,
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
  onSave?: () => void
  entry?: ConfirmOptions['entry']
  danger?: boolean
  busy?: boolean
  kind?: ConfirmKind
  confirmLabel?: string
  cancelLabel?: string
}) {
  const { t } = useTranslation()
  const [answer, setAnswer] = useState<'save' | 'discard'>('save')
  const accept =
    kind === 'delete' ? 'common.delete' : kind === 'leave' ? 'library.wordDiscard' : 'common.yes'
  const cancel =
    kind === 'delete' ? 'common.cancel' : kind === 'leave' ? 'library.wordKeepEditing' : 'common.no'
  // Leaving loses work, so staying is the main button, unless the work can be saved here.
  const staying = kind === 'leave' && !onSave
  const stay = (
    <button
      type="button"
      className="confirmation-cancel"
      disabled={busy}
      onClick={onCancel}
      autoFocus
    >
      {cancelLabel ?? t(cancel)}
    </button>
  )
  const saving = onSave && answer === 'save'
  return (
    <Modal
      className="confirmation-dialog"
      maxWidth={onSave ? 'max-w-lg' : undefined}
      title={title ?? t('common.confirmTitle')}
      onClose={() => {
        if (!busy) onCancel()
      }}
      footer={
        <div className={`confirmation-actions ${staying ? 'is-leaving' : ''}`}>
          {!staying && stay}
          <button
            type="button"
            className={`confirmation-accept ${danger || kind === 'delete' ? 'is-danger' : ''}`}
            disabled={busy}
            onClick={saving ? onSave : onConfirm}
          >
            {saving ? t('common.save') : (confirmLabel ?? t(accept))}
          </button>
          {staying && stay}
        </div>
      }
    >
      <div className="dialog-stack">
        <div className="confirmation-message">{children}</div>
        {entry && (
          <div className="entry-card confirmation-entry">
            <strong className="entry-detail-title" dir="auto">
              {entry.title}
            </strong>
            {entry.detail && (
              <p className="entry-meaning" dir="auto">
                {entry.detail}
              </p>
            )}
          </div>
        )}
        {onSave && (
          <ChoiceCards
            label={title ?? t('common.confirmTitle')}
            value={answer}
            disabled={busy}
            onChange={setAnswer}
            choices={[
              {
                value: 'save',
                icon: 'check',
                title: t('common.save'),
                hint: t('reliability.saveHint'),
              },
              {
                value: 'discard',
                icon: 'delete',
                title: confirmLabel ?? t(accept),
                hint: t('reliability.discardHint'),
              },
            ]}
          />
        )}
      </div>
    </Modal>
  )
}
