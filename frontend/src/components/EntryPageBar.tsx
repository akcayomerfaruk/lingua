import { useTranslation } from 'react-i18next'
import { BackControl } from './BackControl'
import { EntryRowActions } from './EntryRowActions'

/** Above an entry that has the screen to itself: back to the list, its neighbours, and its menu. */
export function EntryPageBar({
  listName,
  name,
  position,
  total,
  busy,
  onBack,
  onTurn,
  onEdit,
  onDelete,
}: {
  listName: string
  name?: string
  /** Its place in the whole list, from 1; 0 when the list does not hold it. */
  position: number
  total: number
  busy?: boolean
  onBack: () => void
  onTurn: (direction: -1 | 1) => void
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="entry-page-bar">
      <BackControl onClick={onBack}>{listName}</BackControl>
      {position > 0 && (
        <p>
          <span className="sr-only">{t('notebook.entry')} </span>
          {position} / {total}
        </p>
      )}
      <div className="entry-dialog-nav">
        {([-1, 1] as const).map((direction) => {
          const label = t(direction < 0 ? 'editor.previous' : 'editor.next')
          return (
            <button
              type="button"
              key={direction}
              className="entry-dialog-icon"
              disabled={
                busy || position < 1 || (direction < 0 ? position === 1 : position >= total)
              }
              onClick={() => onTurn(direction)}
              title={label}
              aria-label={label}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d={direction < 0 ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'} />
              </svg>
            </button>
          )
        })}
      </div>
      {name && <EntryRowActions name={name} onEdit={onEdit} onDelete={onDelete} />}
    </div>
  )
}
