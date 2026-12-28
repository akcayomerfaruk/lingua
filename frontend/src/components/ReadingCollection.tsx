import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReadingCandidate, ReadingRevision } from '../api/reading'
import '../explanation.css'
import { ErrorNotice } from './ErrorNotice'
import { Modal } from './Modal'
import { NavigationIcon } from './NavigationIcon'
import { ReadingSelect } from './ReadingSelect'
import { LEVELS } from '../lib/entryOptions'

/** The entries collected from a text, as they will stand in the notebook. */
export function ReadingCollection({
  items,
  saving,
  error,
  targetCode,
  onClose,
  onRemove,
  onSave,
  onRevise,
}: {
  items: ReadingCandidate[]
  saving: boolean
  error: string
  targetCode?: string
  onClose: () => void
  onRemove: (index: number) => void
  onSave: () => void
  onRevise?: (index: number, changes: ReadingRevision) => Promise<void>
}) {
  const { t } = useTranslation()
  const formId = useId()
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState<ReadingRevision>({
    term: '',
    meaning: '',
    description: '',
    level: 'A1',
  })
  const [revising, setRevising] = useState(false)
  const [editError, setEditError] = useState('')
  const busy = saving || revising
  async function revise() {
    if (editing === null || !onRevise) return
    setRevising(true)
    setEditError('')
    try {
      await onRevise(editing, draft)
      setEditing(null)
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : t('studio.error'))
    } finally {
      setRevising(false)
    }
  }

  if (editing !== null)
    return (
      <Modal
        title={t('common.edit')}
        onClose={() => setEditing(null)}
        busy={busy}
        maxWidth="max-w-4xl"
        className="collection-dialog is-spread"
        footer={
          <>
            <button
              type="button"
              className="btn-ghost"
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              {t('common.cancel')}
            </button>
            <button
              form={formId}
              className="btn-primary"
              disabled={busy || !draft.term.trim() || !draft.meaning.trim()}
            >
              {t(revising ? 'reading.preparingEntry' : 'common.save')}
            </button>
          </>
        }
      >
        <div className="entry-form-layout">
          <form
            id={formId}
            onSubmit={(event) => {
              event.preventDefault()
              void revise()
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
              {items[editing]?.kind === 'topic' && (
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
                options={LEVELS.map((level) => ({
                  value: level,
                  label: level,
                }))}
                onChange={(level) => setDraft((value) => ({ ...value, level }))}
              />
              <p className="reading-muted">{t('reading.editHint')}</p>
              {editError && <ErrorNotice>{editError}</ErrorNotice>}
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

  return (
    <Modal
      title={t(onRevise ? 'reading.reviewCollection' : 'reading.pendingRecords')}
      onClose={onClose}
      busy={busy}
      maxWidth={items.length > 1 ? 'max-w-3xl' : 'max-w-xl'}
      className="collection-dialog"
      footer={
        <button
          type="button"
          className="btn-primary"
          disabled={!items.length || busy}
          onClick={onSave}
        >
          {saving && <span className="lexicon-spinner" aria-hidden="true" />}
          {t(saving ? 'common.loading' : 'reading.saveNotebook')}
        </button>
      }
    >
      <div className="dialog-stack">
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {!items.length && <p>{t('reading.collectionEmpty')}</p>}
        {(['word', 'topic'] as const).map((group) => {
          const entries = items
            .map((item, index) => ({ item, index }))
            .filter(({ item }) => (item.kind === 'topic') === (group === 'topic'))
          if (!entries.length) return null
          return (
            <section key={group} className="collected-group">
              <h3>
                {t(`reading.destinations.${group}`)} <span>{entries.length}</span>
              </h3>
              <ul className={`collected-entries${items.length === 1 ? ' is-single' : ''}`}>
                {entries.map(({ item, index }) => (
                  <li key={index} className="entry-card">
                    <div className="entry-card-heading">
                      <strong className="entry-detail-title" lang={targetCode} dir="auto">
                        {item.term}
                      </strong>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label={t('reading.remove', { term: item.term })}
                        disabled={busy}
                        onClick={() => onRemove(index)}
                      >
                        <NavigationIcon name="delete" />
                      </button>
                    </div>
                    <p className="entry-meaning">{item.meaning}</p>
                    <div className="entry-chips">
                      {item.level && <span className="entry-chip">{item.level}</span>}
                      <span className="entry-chip">{t(`reading.kinds.${item.kind}`)}</span>
                    </div>
                    {onRevise && (
                      <>
                        <details className="collected-details">
                          <summary>{t('reading.details')}</summary>
                          <div>
                            {item.kind === 'topic' ? (
                              <p>{item.description}</p>
                            ) : (
                              item.details && (
                                <p>
                                  <span lang={targetCode}>{item.details.phonetic}</span>{' '}
                                  {item.details.phonetic_native}
                                  <br />
                                  {item.details.pronunciation_note_native}
                                </p>
                              )
                            )}
                            <blockquote className="explanation-quote" lang={targetCode} dir="auto">
                              {item.example}
                            </blockquote>
                            <p>{item.translation}</p>
                          </div>
                        </details>
                        <button
                          type="button"
                          className="btn-secondary justify-self-start"
                          disabled={busy}
                          onClick={() => {
                            setEditing(index)
                            setDraft({
                              term: item.term,
                              meaning: item.meaning,
                              description: item.description,
                              level: item.level,
                            })
                            setEditError('')
                          }}
                        >
                          <NavigationIcon name="edit" />
                          {t('common.edit')}
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </Modal>
  )
}
