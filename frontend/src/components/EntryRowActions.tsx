import { MenuOption, NotebookMenu } from './NotebookMenu'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '../hooks/useConfirm'
import type { LearningStatus } from '../types'

export function EntryRowActions({
  name,
  onEdit,
  onView,
  onDelete,
}: {
  name: string
  onEdit: () => void
  onView: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="entry-row-tools" onClick={(event) => event.stopPropagation()}>
      <NotebookMenu
        triggerClass="btn-icon"
        label={`${t('library.actions')}: ${name}`}
        chevron={null}
        panelClass="entry-action-popover"
        trigger={
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="19" cy="12" r="1.5" />
          </svg>
        }
      >
        {(close) => (
          <>
            <MenuOption
              onSelect={() => {
                close()
                onView()
              }}
            >
              {t('detail.expand')}
            </MenuOption>
            <MenuOption
              onSelect={() => {
                close()
                onEdit()
              }}
            >
              {t('common.edit')}
            </MenuOption>
            <MenuOption
              danger
              onSelect={() => {
                close()
                onDelete()
              }}
            >
              {t('common.delete')}
            </MenuOption>
          </>
        )}
      </NotebookMenu>
    </div>
  )
}

export function EntryStatusMenu({
  status,
  name,
  kind,
  onChange,
}: {
  status: LearningStatus
  name: string
  kind: 'word' | 'topic'
  onChange: (status: LearningStatus) => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  async function pick(next: LearningStatus) {
    if (next === status) return
    // Only a change that throws review progress away is worth a question.
    const reset = status === 'reviewing' || status === 'learned'
    if (
      !reset ||
      (await confirm({
        message: t(`${kind === 'word' ? 'learning' : 'topics'}.resetConfirm`, {
          status: t(`learning.${next}`),
        }),
        danger: true,
      }))
    )
      onChange(next)
  }
  return (
    <div className="entry-row-status" onClick={(event) => event.stopPropagation()}>
      <NotebookMenu
        triggerClass="entry-status-control"
        status={status}
        panelClass="entry-action-popover"
        label={`${t('detail.learningStatus')}: ${name}, ${t(`learning.${status}`)}`}
        trigger={
          <>
            <i aria-hidden="true" />
            {t(`learning.${status}`)}
          </>
        }
      >
        {(close) =>
          (['new', 'learning'] as const).map((value) => (
            <MenuOption
              key={value}
              selected={value === status}
              onSelect={() => {
                close()
                void pick(value)
              }}
            >
              {t(`learning.${value}`)}
            </MenuOption>
          ))
        }
      </NotebookMenu>
    </div>
  )
}
