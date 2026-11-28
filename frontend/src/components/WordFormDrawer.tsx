import type { ReactNode } from 'react'
import type { ConfirmOptions } from '../hooks/useConfirm'
import { EntryDialog, EntryFormActions } from './EntryDialog'


export function WordFormDrawer({ title, formId, submitting, submitLabel, submittingLabel, children, onClose, eyebrow, draftConfirmation }: {
  title: string; formId: string; submitting: boolean; submitLabel: string; submittingLabel: string
  children: ReactNode; onClose: () => void; eyebrow?: string
  draftConfirmation?: ConfirmOptions
}) {
  return <EntryDialog title={title} eyebrow={eyebrow} busy={submitting} onClose={onClose} draftConfirmation={draftConfirmation} footer={<EntryFormActions formId={formId} submitting={submitting} submitLabel={submitLabel} submittingLabel={submittingLabel} onCancel={onClose} />}>
    {children}
  </EntryDialog>
}
