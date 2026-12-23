import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReadingCandidate, ReadingRevision } from '../api/reading'
import { Modal } from './Modal'
import { ReadingSelect } from './ReadingSelect'
import { NavigationIcon } from './NavigationIcon'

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
  return (
    <Modal
      title={t(onRevise ? 'reading.reviewCollection' : 'reading.pendingRecords')}
      onClose={onClose}
      busy={busy || editing !== null}
      maxWidth="max-w-2xl"
      className="reading-dialog reading-collection-dialog"
      footer={
        <div className="reading-collection-footer">
          {error && (
            <p role="alert" className="reading-error">
              {error}
            </p>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={!items.length || busy || editing !== null}
            onClick={onSave}
          >
            {saving && <span className="lexicon-spinner" aria-hidden="true" />}
            <NavigationIcon name="notebooks" />
            {t(saving ? 'common.loading' : 'reading.saveNotebook')}
          </button>
        </div>
      }
    >
      {onRevise && <p className="reading-muted">{t('reading.reviewHint')}</p>}
      {!items.length && <p>{t('reading.collectionEmpty')}</p>}
      {!onRevise ? (
        <div className="reading-record-groups">
          {(['word', 'topic'] as const).map((group) => {
            const entries = items
              .map((item, index) => ({ item, index }))
              .filter(({ item }) =>
                group === 'topic' ? item.kind === 'topic' : item.kind !== 'topic',
              )
            if (!entries.length) return null
            return (
              <section key={group}>
                <h3>
                  {t(`reading.destinations.${group}`)} <span>{entries.length}</span>
                </h3>
                <ul>
                  {entries.map(({ item, index }) => (
                    <li key={index}>
                      <div>
                        <strong lang={targetCode} dir="auto">
                          {item.term}
                        </strong>
                        <p>{item.meaning}</p>
                      </div>
                      <button
                        type="button"
                        className="btn-icon reading-remove"
                        aria-label={t('reading.remove', { term: item.term })}
                        disabled={saving}
                        onClick={() => onRemove(index)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      ) : (
        <ul className="reading-collected-list">
          {items.map((item, index) => (
            <li key={index}>
              <div className="reading-collected-copy">
                <div className="reading-collected-heading">
                  <span className="notebook-eyebrow">
                    {t(`reading.destinations.${item.kind === 'topic' ? 'topic' : 'word'}`)} ·{' '}
                    {t(`reading.kinds.${item.kind}`)} · {item.level}
                  </span>
                  <div className="reading-collected-actions">
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={busy || editing !== null}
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
                      {t('common.edit')}
                    </button>
                    <button
                      type="button"
                      className="btn-icon reading-remove"
                      aria-label={t('reading.remove', { term: item.term })}
                      disabled={busy || editing !== null}
                      onClick={() => onRemove(index)}
                    >
                      ×
                    </button>
                  </div>
                </div>
                {editing === index ? (
                  <form
                    className="reading-edit-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void revise()
                    }}
                  >
                    <fieldset disabled={busy}>
                      <label>
                        {t('reading.entryTitle')}
                        <input
                          required
                          maxLength={200}
                          value={draft.term}
                          onChange={(e) => setDraft((v) => ({ ...v, term: e.target.value }))}
                        />
                      </label>
                      <label>
                        {t('reading.contextMeaning')}
                        <textarea
                          required
                          maxLength={1500}
                          value={draft.meaning}
                          onChange={(e) => setDraft((v) => ({ ...v, meaning: e.target.value }))}
                        />
                      </label>
                      {item.kind === 'topic' && (
                        <label>
                          {t('reading.usage')}
                          <textarea
                            required
                            minLength={10}
                            maxLength={4000}
                            value={draft.description}
                            onChange={(e) =>
                              setDraft((v) => ({ ...v, description: e.target.value }))
                            }
                          />
                        </label>
                      )}
                      <ReadingSelect
                        label={t('reading.level')}
                        value={draft.level}
                        options={['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level) => ({
                          value: level,
                          label: level,
                        }))}
                        onChange={(level) => setDraft((value) => ({ ...value, level }))}
                      />
                      <p className="reading-muted">{t('reading.editHint')}</p>
                      {editError && (
                        <p role="alert" className="reading-error">
                          {editError}
                        </p>
                      )}
                      <div className="reading-exit-actions">
                        <button
                          className="btn-primary"
                          disabled={busy || !draft.term.trim() || !draft.meaning.trim()}
                        >
                          {t(revising ? 'reading.preparingEntry' : 'common.save')}
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={busy}
                          onClick={() => setEditing(null)}
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    </fieldset>
                  </form>
                ) : (
                  <>
                    <h3 lang={targetCode} dir="auto">
                      {item.term}
                    </h3>
                    <p className="reading-collected-meaning">{item.meaning}</p>
                    <details>
                      <summary>{t('reading.details')}</summary>
                      <div className="reading-collected-details">
                        {item.kind === 'topic' ? (
                          <p>{item.description}</p>
                        ) : (
                          <section className="reading-collected-pronunciation">
                            <div className="reading-collected-spelling">
                              <span lang={targetCode}>{item.details?.phonetic}</span>
                              <span>{item.details?.phonetic_native}</span>
                            </div>
                            <p>{item.details?.pronunciation_note_native}</p>
                          </section>
                        )}
                        <div className="lexicon-example">
                          <blockquote lang={targetCode} dir="auto">
                            {item.example}
                          </blockquote>
                          <p className="reading-muted">{item.translation}</p>
                        </div>
                      </div>
                    </details>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
