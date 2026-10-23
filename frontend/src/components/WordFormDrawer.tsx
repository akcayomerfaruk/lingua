import type { ReactNode } from 'react'
import { EntryDialog, EntryFormActions } from './EntryDialog'


export function WordFormDrawer({ title, formId, submitting, submitLabel, submittingLabel, children, onClose, eyebrow }: {
  title: string; formId: string; submitting: boolean; submitLabel: string; submittingLabel: string
  children: ReactNode; onClose: () => void; eyebrow?: string
}) {
  return <EntryDialog title={title} eyebrow={eyebrow} busy={submitting} onClose={onClose} footer={<EntryFormActions formId={formId} submitting={submitting} submitLabel={submitLabel} submittingLabel={submittingLabel} onCancel={onClose} />}>
    {children}
  </EntryDialog>
}
