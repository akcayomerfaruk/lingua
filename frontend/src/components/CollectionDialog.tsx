import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReadingRevision } from '../api/reading'
import type { CollectedEntry } from '../hooks/useCollection'
import '../explanation.css'
import { LEVELS } from '../lib/entryOptions'
import { ErrorNotice } from './ErrorNotice'
import { Modal } from './Modal'
import { NavigationIcon } from './NavigationIcon'
import { ReadingSelect } from './ReadingSelect'

/** The words and topics collected while studying; the chosen ones go into the notebook. */
export function CollectionDialog({
  items,
  saving,
  error,
  targetCode,
  dropOnClose,
  onChoose,
  onRevise,
  onAdd,
  onClose,
  onLeave,
}: {
  items: CollectedEntry[]
  saving: boolean
  error: string
  targetCode?: string
  dropOnClose: boolean
  onChoose: (id: number, chosen: boolean) => void
  onRevise: (id: number, changes: ReadingRevision) => Promise<void>
  onAdd: () => void
  onClose: () => void
  /** Set when the page is about to be left: leaves without adding anything. */
  onLeave?: () => void
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<CollectedEntry | null>(null)
  // Leaving goes on by itself once everything is added, also when adding had begun before.
  const wasSaving = useRef(saving)
  useEffect(() => {
    if (wasSaving.current && !saving && !error) onLeave?.()
    wasSaving.current = saving
  }, [saving, error, onLeave])
  const chosen = items.filter((item) => item.chosen && item.state !== 'saved').length
  const groups = (['word', 'topic'] as const)
    .map((kind) => ({
      kind,
      items: items.filter(({ entry }) => (entry.kind === 'topic') === (kind === 'topic')),
    }))
    .filter((group) => group.items.length)

  if (editing)
    return (
      <EditCollected
        item={editing}
        targetCode={targetCode}
        onSave={(changes) => onRevise(editing.id, changes)}
        onClose={() => setEditing(null)}
      />
    )

  const lead = saving
    ? onLeave
      ? 'reading.collectedLeaving'
      : 'reading.collectedSaving'
    : 'reading.collectedLead'
  return (
    <Modal
      title={t('reading.collectedTitle')}
      onClose={onClose}
      busy={saving && !!onLeave}
      maxWidth="max-w-xl"
      className="collection-dialog"
      footer={
        saving && !onLeave ? (
          <button type="button" className="btn-primary" onClick={onClose}>
            {t('common.close')}
          </button>
        ) : (
          <>
            <button
              type="button"
              className={onLeave ? 'btn-secondary' : 'btn-ghost'}
              disabled={saving}
              onClick={onLeave ?? onClose}
            >
              {t(
                onLeave
                  ? 'reading.discardExit'
                  : dropOnClose
                    ? 'common.cancel'
                    : 'reading.collectedLater',
              )}
            </button>
            {items.length > 0 && (
              <button
                type="button"
                className="btn-primary"
                disabled={!chosen || saving}
                onClick={onAdd}
              >
                {saving && <span className="lexicon-spinner" aria-hidden="true" />}
                {t('reading.addCollected', { count: chosen })}
              </button>
            )}
          </>
        )
      }
    >
      <div className="dialog-stack">
        <p className="collected-lead" role={saving ? 'status' : undefined}>
          {t(items.length ? lead : 'reading.collectionEmpty')}
        </p>
        {error && !saving && <ErrorNotice>{error}</ErrorNotice>}
        {groups.map((group) => (
          <section key={group.kind} className="collected-group">
            {groups.length > 1 && (
              <h3>
                {t(`reading.destinations.${group.kind}`)} <span>{group.items.length}</span>
              </h3>
            )}
            <ul className="collected-list">
              {group.items.map((item) => (
                <CollectedRow
                  key={item.id}
                  item={item}
                  saving={saving}
                  targetCode={targetCode}
                  onChoose={(value) => onChoose(item.id, value)}
                  onEdit={() => setEditing(item)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  )
}

function CollectedRow({
  item: { entry, chosen, state },
  saving,
  targetCode,
  onChoose,
  onEdit,
}: {
  item: CollectedEntry
  saving: boolean
  targetCode?: string
  onChoose: (chosen: boolean) => void
  onEdit: () => void
}) {
  const { t } = useTranslation()
  const progress =
    state === 'saving'
      ? 'reading.entrySaving'
      : state === 'saved'
        ? 'studyFlow.suggestionAdded'
        : state === 'failed'
          ? 'reading.entryFailed'
          : null
  return (
    <li className={`collected-row is-${state}`}>
      <label>
        {state === 'saving' ? (
          <span className="lexicon-spinner" aria-hidden="true" />
        ) : (
          <span className="collected-check">
            <input
              type="checkbox"
              checked={chosen}
              disabled={saving || state === 'saved'}
              onChange={(event) => onChoose(event.target.checked)}
            />
            <NavigationIcon name="check" />
          </span>
        )}
        <span className="collected-copy">
          <strong
            className="entry-detail-title"
            lang={entry.kind === 'topic' ? undefined : targetCode}
            dir="auto"
          >
            {entry.term}
          </strong>
          <span>{entry.meaning}</span>
        </span>
      </label>
      {entry.level && <span className="lesson-level">{entry.level}</span>}
      {progress && <em role="status">{t(progress)}</em>}
      {!saving && state !== 'saved' && (
        <button
          type="button"
          className="btn-icon"
          aria-label={t('reading.editCollected', { term: entry.term })}
          onClick={onEdit}
        >
          <NavigationIcon name="edit" />
        </button>
      )}
    </li>
  )
}

function EditCollected({
  item: { entry },
  targetCode,
  onSave,
  onClose,
}: {
  item: CollectedEntry
  targetCode?: string
  onSave: (changes: ReadingRevision) => Promise<void>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const formId = useId()
  const [draft, setDraft] = useState<ReadingRevision>({
    term: entry.term,
    meaning: entry.meaning,
    description: entry.description,
    level: entry.level,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setBusy(true)
    setError('')
    try {
      await onSave(draft)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('studio.error'))
      setBusy(false)
    }
  }
  return (
    <Modal
      title={t('common.edit')}
      onClose={onClose}
      busy={busy}
      maxWidth="max-w-4xl"
      className="collection-dialog is-spread"
      footer={
        <>
          <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            form={formId}
            className="btn-primary"
            disabled={busy || !draft.term.trim() || !draft.meaning.trim()}
          >
            {t(busy ? 'common.loading' : 'common.save')}
          </button>
        </>
      }
    >
      <div className="entry-form-layout">
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <fieldset disabled={busy} className="collected-form">
            <label>
              <span className="field-label">{t('reading.entryTitle')}</span>
              <input
                className="input"
                required
                maxLength={200}
                value={draft.term}
                lang={targetCode}
                onChange={(e) => setDraft((v) => ({ ...v, term: e.target.value }))}
              />
            </label>
            <label>
              <span className="field-label">{t('reading.contextMeaning')}</span>
              <textarea
                className="input"
                required
                maxLength={1500}
                value={draft.meaning}
                onChange={(e) => setDraft((v) => ({ ...v, meaning: e.target.value }))}
              />
            </label>
            {entry.kind === 'topic' && (
              <label>
                <span className="field-label">{t('reading.usage')}</span>
                <textarea
                  className="input"
                  required
                  minLength={10}
                  maxLength={4000}
                  value={draft.description}
                  onChange={(e) => setDraft((v) => ({ ...v, description: e.target.value }))}
                />
              </label>
            )}
            <ReadingSelect
              label={t('reading.level')}
              value={draft.level}
              options={LEVELS.map((level) => ({ value: level, label: level }))}
              onChange={(level) => setDraft((value) => ({ ...value, level }))}
            />
            {error && <ErrorNotice>{error}</ErrorNotice>}
          </fieldset>
        </form>
        <aside className="entry-preview" aria-hidden="true">
          <p className="book-kicker">{t('editor.inNotebook')}</p>
          <div className="entry-card">
            <p className="entry-detail-title" lang={targetCode} dir="auto">
              {draft.term}
            </p>
            <p className="entry-meaning">{draft.meaning}</p>
            <div className="entry-chips">
              <span className="entry-chip">{draft.level}</span>
            </div>
          </div>
        </aside>
      </div>
    </Modal>
  )
}
