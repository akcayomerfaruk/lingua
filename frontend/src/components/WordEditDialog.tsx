import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LoadingBar } from './LoadingBar'
import { EntryDialog, EntryFormActions } from './EntryDialog'

export function WordEditDialog({
  wordId,
  formId,
  submitting,
  onClose,
  children,
}: {
  wordId: number
  formId: string
  submitting: boolean
  onClose: () => void
  /** The form; absent while the word is loading. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <EntryDialog
      form
      title={t('words.editTitle')}
      busy={submitting}
      onClose={onClose}
      entryKey={wordId}
      footer={
        children && (
          <EntryFormActions
            formId={formId}
            submitting={submitting}
            submitLabel={t('common.save')}
            submittingLabel={t('common.saving')}
            onCancel={onClose}
          />
        )
      }
    >
      <LoadingBar active={!children} label={t('common.loading')} />
      {children ?? <div className="min-h-48" />}
    </EntryDialog>
  )
}
