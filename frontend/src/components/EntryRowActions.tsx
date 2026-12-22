import { MenuOption, NotebookMenu } from './NotebookMenu'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '../hooks/useConfirm'
import type { LearningStatus } from '../types'

export function EntryRowActions({ name, onEdit, onView, onDelete }: {
  name: string; onEdit: () => void; onView: () => void; onDelete: () => void
}) {
  const { t } = useTranslation()
  return <div className="entry-row-tools" onClick={event => event.stopPropagation()}>
    <button type="button" className="btn-icon" onClick={onEdit} title={t('common.edit')} aria-label={`${t('common.edit')}: ${name}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m4 20 4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Zm10-13 3 3" /></svg>
    </button>
    <NotebookMenu triggerClass="btn-icon" label={`${t('library.actions')}: ${name}`} chevron={null} panelClass="entry-action-popover"
      trigger={<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>}>
      {close => <>
        <MenuOption onSelect={() => { close(); onView() }}>{t('detail.expand')}</MenuOption>
        <MenuOption danger onSelect={() => { close(); onDelete() }}>{t('common.delete')}</MenuOption>
      </>}
    </NotebookMenu>
  </div>
}

export function EntryStatusMenu({ status, name, kind, onChange }: {
  status: LearningStatus; name: string; kind: 'word' | 'topic'; onChange: (status: LearningStatus) => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  async function pick(next: LearningStatus) {
    if (next === status) return
    // Only a change that throws review progress away is worth a question.
    const reset = status === 'reviewing' || status === 'learned'
    if (!reset || await confirm({ message: t(`${kind === 'word' ? 'learning' : 'topics'}.resetConfirm`, { status: t(`learning.${next}`) }), danger: true })) onChange(next)
  }
  return <div onClick={event => event.stopPropagation()}>
    <NotebookMenu triggerClass="entry-status-control" status={status} panelClass="entry-action-popover opens-start"
      label={`${t('detail.learningStatus')}: ${name}, ${t(`learning.${status}`)}`}
      trigger={<><i aria-hidden="true"/>{t(`learning.${status}`)}</>}>
      {close => (['new', 'learning'] as const).map(value => <MenuOption key={value} selected={value === status}
        onSelect={() => { close(); void pick(value) }}>{t(`learning.${value}`)}</MenuOption>)}
    </NotebookMenu>
  </div>
}
