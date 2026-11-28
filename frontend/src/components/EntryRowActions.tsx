import { NotebookChevron } from './NotebookChevron'
import { useTranslation } from 'react-i18next'
import { useNotebookPopover } from '../hooks/useNotebookPopover'
import { useConfirm } from '../hooks/useConfirm'
import type { LearningStatus } from '../types'

export function EntryRowActions({ name, onEdit, onView, onDelete }: {
  name: string; onEdit: () => void; onView: () => void; onDelete: () => void
}) {
  const { t } = useTranslation()
  const {open, setOpen, ref, id, onKeyDown} = useNotebookPopover()
  return <div className="entry-row-tools" onClick={event => event.stopPropagation()}>
    <button type="button" className="btn-icon" onClick={onEdit} title={t('common.edit')} aria-label={`${t('common.edit')}: ${name}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m4 20 4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Zm10-13 3 3" /></svg>
    </button>
    <div ref={ref} onKeyDown={onKeyDown} className="relative">
      <button type="button" className="btn-icon" aria-expanded={open} aria-controls={id} aria-label={`${t('library.actions')}: ${name}`} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>
      </button>
      {open && <div id={id} className="notebook-popover entry-action-popover">
        <button type="button" onClick={() => { setOpen(false); onView() }}>{t('detail.expand')}</button>
        <button type="button" className="entry-danger" onClick={() => { setOpen(false); onDelete() }}>{t('common.delete')}</button>
      </div>}
    </div>
  </div>
}

export function EntryStatusMenu({ status, name, kind, onChange }: {
  status: LearningStatus; name: string; kind: 'word' | 'topic'; onChange: (status: LearningStatus) => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const {open, setOpen, ref, id, onKeyDown} = useNotebookPopover()
  async function pick(next: LearningStatus) {
    setOpen(false)
    if (next === status) return
    const reset = status === 'reviewing' || status === 'learned'
    if (await confirm({ message: t(`${kind === 'word' ? 'learning' : 'topics'}.${reset ? 'resetConfirm' : 'changeConfirm'}`, { status: t(`learning.${next}`) }), danger: reset })) onChange(next)
  }
  return <div ref={ref} onKeyDown={onKeyDown} className="relative" onClick={event => event.stopPropagation()}>
    <button type="button" className="entry-status-control" data-status={status} aria-expanded={open} aria-controls={id} aria-label={`${t('detail.learningStatus')}: ${name}, ${t(`learning.${status}`)}`} onClick={() => setOpen(!open)}>
      <i aria-hidden="true"/>{t(`learning.${status}`)}<NotebookChevron />
    </button>
    {open && <div id={id} className="notebook-popover entry-action-popover">{(['new', 'learning'] as const).map(value => <button type="button" key={value} aria-pressed={value === status} onClick={() => void pick(value)}>{t(`learning.${value}`)}{value === status && <span aria-hidden="true">✓</span>}</button>)}</div>}
  </div>
}
