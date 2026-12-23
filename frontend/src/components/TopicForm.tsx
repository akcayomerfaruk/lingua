import { EntryLabelPicker } from './EntryLabelPicker'
import { useDraftGuard } from '../hooks/useDraftGuard'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { topicsApi, type TopicInput } from '../api/topics'
import { ApiError } from '../api/client'
import { EntrySaveError } from './EntrySaveError'
import type { Topic, WordLevel } from '../types'
import { LevelCombobox } from './WordForm'
import { NotebookChevron } from './NotebookChevron'

export function TopicForm({
  formId,
  courseId,
  initial,
  onSubmit,
  saveError,
  onReload = () => {},
  quickAdd = false,
}: {
  formId: string
  courseId: number
  initial?: Topic | null
  onSubmit: (values: TopicInput) => void
  saveError?: unknown
  onReload?: () => void
  quickAdd?: boolean
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [level, setLevel] = useState(initial?.level ?? '')
  const [version] = useState(initial?.version)
  const [labelIds, setLabelIds] = useState<number[]>(initial?.labels.map((label) => label.id) ?? [])
  useDraftGuard({ title, description, level, labelIds: [...labelIds].sort((a, b) => a - b) })
  const editRevision = useRef(0)
  const descriptionInput = useRef<HTMLTextAreaElement>(null)
  const [suggesting, setSuggesting] = useState(false)
  const [aiError, setAiError] = useState('')

  async function suggest() {
    if (!title.trim() || suggesting || (description.trim() && level)) return
    const revision = editRevision.current
    setSuggesting(true)
    setAiError('')
    try {
      const result = await topicsApi.suggest(courseId, {
        title: title.trim(),
        description: description.trim() || null,
        level: (level || null) as WordLevel | null,
      })
      if (revision !== editRevision.current) return
      if (!description.trim()) {
        descriptionInput.current?.setCustomValidity('')
        setDescription(result.description)
      }
      if (!level) setLevel(result.level)
    } catch (error) {
      const code =
        error instanceof ApiError
          ? (error.code ??
            (typeof error.detail === 'string' ? error.detail : 'provider_unavailable'))
          : 'provider_unavailable'
      setAiError(
        t(`studio.errors.${code}`, { defaultValue: t('studio.errors.provider_unavailable') }),
      )
    } finally {
      setSuggesting(false)
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim() || !description.trim()) {
      const form = event.currentTarget as HTMLFormElement
      const field = form.elements.namedItem(!title.trim() ? 'title' : 'description') as
        HTMLInputElement | HTMLTextAreaElement
      field.setCustomValidity(
        t(!title.trim() ? 'topics.titlePlaceholder' : 'lessonNotebook.missingDescription'),
      )
      field.reportValidity()
      return
    }
    onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      level: (level || null) as WordLevel | null,
      label_ids: labelIds,
      version,
    })
  }

  const classification = (
    <section className="entry-form-section">
      <h3>{t('editor.classification')}</h3>
      <div className="topic-classification grid items-start gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <div className="w-full max-w-36">
          <span className="field-label">{t('words.fields.level')}</span>
          <LevelCombobox
            value={level}
            onChange={(value) => {
              editRevision.current += 1
              setLevel(value)
            }}
          />
        </div>
        <EntryLabelPicker
          courseId={courseId}
          scope="topic"
          value={labelIds}
          onChange={setLabelIds}
        />
      </div>
    </section>
  )

  return (
    <form
      id={formId}
      onSubmit={submit}
      className="entry-form"
      onChangeCapture={() => {
        editRevision.current += 1
      }}
    >
      <EntrySaveError error={saveError} onReload={onReload} />
      <section className="entry-form-section">
        <h3>{t('editor.basics')}</h3>
        <div className="grid gap-4 sm:grid-cols-6">
          <label className="block sm:col-span-6">
            <span className="field-label">
              {t('topics.titlePlaceholder')} <span className="text-sage-500">*</span>
            </span>
            <div className="flex gap-2">
              <input
                name="title"
                value={title}
                data-quick-add-first={quickAdd || undefined}
                onChange={(event) => {
                  event.target.setCustomValidity('')
                  setTitle(event.target.value)
                }}
                className="input"
                required
                maxLength={200}
              />
              <button
                type="button"
                onClick={() => void suggest()}
                disabled={!title.trim() || suggesting || (!!description.trim() && !!level)}
                className="btn-ghost entry-ai-button"
                title={t('words.suggest')}
                aria-label={t('words.suggest')}
              >
                {suggesting ? (
                  <span className="ai-suggest-loader" aria-hidden="true">
                    <span className="ai-suggest-trail">
                      <span />
                      <span />
                      <span />
                    </span>
                  </span>
                ) : (
                  <span>{t('library.aiComplete')}</span>
                )}
              </button>
            </div>
          </label>
          {aiError && (
            <div className="studio-error sm:col-span-6" role="alert">
              {aiError}{' '}
              <button type="button" className="btn-secondary" onClick={() => void suggest()}>
                {t('insights.retry')}
              </button>{' '}
              <Link to="/settings">{t('studio.settings')}</Link>
            </div>
          )}
          <label className="block sm:col-span-6">
            <span className="field-label">
              {t('topics.descPlaceholder')} <span className="text-sage-500">*</span>
            </span>
            <textarea
              ref={descriptionInput}
              name="description"
              value={description}
              onChange={(event) => {
                event.target.setCustomValidity('')
                setDescription(event.target.value)
              }}
              className="input min-h-28"
              rows={4}
              maxLength={4000}
              required
            />
          </label>
        </div>
      </section>
      {quickAdd ? (
        <details className="entry-form-disclosure quick-add-more">
          <summary>
            {t('quickAdd.more')}
            <NotebookChevron />
          </summary>
          <div>{classification}</div>
        </details>
      ) : (
        classification
      )}
    </form>
  )
}
