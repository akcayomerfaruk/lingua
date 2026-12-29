import { memo } from 'react'
import type { LearningStatus } from '../types'
import { EntryRowActions, EntryStatusMenu } from './EntryRowActions'
import { SpeakButton } from './SpeakButton'

export type RowAction = 'select' | 'edit' | 'delete'

/** One word or topic in its list. Drawn again only when something of its own changes. */
export const EntryListRow = memo(function EntryListRow({
  kind,
  id,
  name,
  detail,
  status,
  selected,
  menu,
  langCode,
  onAction,
  onSetStatus,
}: {
  kind: 'word' | 'topic'
  id: number
  name: string
  detail?: string | null
  status: LearningStatus
  selected: boolean
  /** Otherwise the entry's own page has it. */
  menu: boolean
  /** The language in which the name can be heard. */
  langCode?: string
  onAction: (action: RowAction, id: number) => void
  onSetStatus: (id: number, status: LearningStatus) => void
}) {
  return (
    <li
      className={`notebook-entry-card cursor-pointer ${selected ? 'is-selected' : ''}`}
      onClick={() => onAction('select', id)}
    >
      <div className="notebook-row-heading">
        <button
          type="button"
          className="notebook-row-term notebook-row-select"
          aria-pressed={selected}
          onClick={(event) => {
            event.stopPropagation()
            onAction('select', id)
          }}
        >
          <span className="pen-mark">{name}</span>
        </button>
        {langCode && <SpeakButton text={name} langCode={langCode} variant="compact" slow={false} />}
      </div>
      <p>{detail || '—'}</p>
      <EntryStatusMenu
        kind={kind}
        status={status}
        name={name}
        onChange={(next) => onSetStatus(id, next)}
      />
      {menu && (
        <EntryRowActions
          name={name}
          onEdit={() => onAction('edit', id)}
          onDelete={() => onAction('delete', id)}
        />
      )}
    </li>
  )
})
