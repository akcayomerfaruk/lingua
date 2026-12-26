import { EntryPreview } from './EntryPreview'
import { EntryLabelPicker } from './EntryLabelPicker'
import { useDraftGuard } from '../hooks/useDraftGuard'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { topicsApi, type TopicInput } from '../api/topics'
import type { Topic, WordLevel } from '../types'
import { SpellingQuestion } from './SpellingCorrection'
import { SuggestionField } from './SuggestionField'
import { applySuggestion, restoreValues, type AppliedSuggestion } from '../lib/suggestedValues'
import { LevelCombobox, QuickAddMoreLabel } from './WordForm'
import { NotebookChevron } from './NotebookChevron'

export function TopicForm({
  formId,
  courseId,
  initial,
  onSubmit,
  quickAdd = false,
}: {
  formId: string
  courseId: number
  initial?: Topic | null
  onSubmit: (values: TopicInput) => void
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
  const [aiError, setAiError] = useState<unknown>(null)
  const [applied, setApplied] = useState<AppliedSuggestion>()
  const [correction, setCorrection] = useState<string | null>(null)

  function showValues(values: Record<string, string>) {
    descriptionInput.current?.setCustomValidity('')
    setTitle(values.title)
    setDescription(values.description)
    setLevel(values.level)
  }

  async function suggest() {
    if (!title.trim() || suggesting) return
    const revision = editRevision.current
    setSuggesting(true)
    setAiError(null)
    try {
      const result = await topicsApi.suggest(courseId, {
        title: title.trim(),
        // An earlier suggestion says nothing about what the user wants here.
        description:
          description === applied?.filled.description ? null : description.trim() || null,
        level: level === applied?.filled.level ? null : ((level || null) as WordLevel | null),
      })
      if (revision !== editRevision.current) return
      const next = applySuggestion(
        { title, description, level },
        { description: result.description, level: result.level },
        applied,
      )
      showValues(next.values)
      setApplied(next.applied)
      setCorrection(result.corrected_title ?? null)
    } catch (error) {
      setAiError(error)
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
    <div className="entry-form-layout">
      <form
        id={formId}
        onSubmit={submit}
        className="entry-form"
        onChangeCapture={() => {
          editRevision.current += 1
        }}
      >
        <section className="entry-form-section">
          {!quickAdd && <h3>{t('editor.basics')}</h3>}
          <div className="grid gap-4 sm:grid-cols-6">
            <SuggestionField
              label={t('topics.titlePlaceholder')}
              input={{
                name: 'title',
                value: title,
                maxLength: 200,
                onChange: (event) => {
                  event.target.setCustomValidity('')
                  setTitle(event.target.value)
                },
                ...(quickAdd && { 'data-quick-add-first': true }),
              }}
              busy={suggesting}
              error={aiError}
              onSuggest={() => void suggest()}
              onRestore={
                applied && Object.keys(applied.replaced).length
                  ? () => {
                      showValues(restoreValues({ title, description, level }, applied))
                      setApplied(undefined)
                    }
                  : undefined
              }
            />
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
              <QuickAddMoreLabel hint={t('quickAdd.moreTopic')} />
              <NotebookChevron />
            </summary>
            <div>{classification}</div>
          </details>
        ) : (
          classification
        )}
      </form>
      <EntryPreview
        title={title}
        emptyTitle={t('topics.titlePlaceholder')}
        text={description}
        emptyText={t('topics.descPlaceholder')}
        level={level}
        scope="topic"
        courseId={courseId}
        labelIds={labelIds}
      />
      {correction && (
        <SpellingQuestion
          from={title}
          to={correction}
          onKeep={() => setCorrection(null)}
          onAccept={() => {
            const next = applySuggestion({ title }, { title: correction })
            setTitle(correction)
            setApplied((current) => ({
              filled: { ...current?.filled, ...next.applied.filled },
              replaced: { ...current?.replaced, ...next.applied.replaced },
            }))
            setCorrection(null)
          }}
        />
      )}
    </div>
  )
}
