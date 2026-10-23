import { useDraftGuard } from '../hooks/useDraftGuard'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { topicsApi, type TopicInput } from '../api/topics'
import { ApiError } from '../api/client'
import type { Label, Topic, WordLevel } from '../types'
import { labelColor } from './labelColors'
import { LevelCombobox } from './WordForm'


export function TopicForm({ formId, courseId, initial, labels, onSubmit, saveError }: {
  formId: string
  courseId: number
  initial?: Topic | null
  labels: Label[]
  onSubmit: (values: TopicInput) => void
  saveError: boolean
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [level, setLevel] = useState(initial?.level ?? '')
  const [labelIds, setLabelIds] = useState<number[]>(initial?.labels.map(label => label.id) ?? [])
  useDraftGuard({title, description, level, labelIds: [...labelIds].sort((a,b) => a-b)})
  const editRevision = useRef(0)
  const [suggesting, setSuggesting] = useState(false)
  const [aiError, setAiError] = useState('')
  const [suggested, setSuggested] = useState(false)

  async function suggest() {
    if (!title.trim() || suggesting || (description.trim() && level)) return
    const revision = editRevision.current
    setSuggesting(true)
    setAiError('')
    setSuggested(false)
    try {
      const result = await topicsApi.suggest(courseId, {
        title: title.trim(), description: description.trim() || null,
        level: (level || null) as WordLevel | null,
      })
      if (revision !== editRevision.current) return
      if (!description.trim()) setDescription(result.description)
      if (!level) setLevel(result.level)
      setSuggested(true)
    } catch (error) {
      const code = error instanceof ApiError
        ? (error.code ?? (typeof error.detail === 'string' ? error.detail : 'provider_unavailable'))
        : 'provider_unavailable'
      setAiError(t(`studio.errors.${code}`, { defaultValue: t('studio.errors.provider_unavailable') }))
    } finally {
      setSuggesting(false)
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    onSubmit({ title: title.trim(), description: description.trim() || null,
      level: (level || null) as WordLevel | null, label_ids: labelIds })
  }

  return <form id={formId} onSubmit={submit} className="entry-form" onChangeCapture={() => { editRevision.current += 1 }}>
    {saveError && <p role="alert" className="text-sm text-rose-600">{t('desk.saveError')}</p>}
    <section className="entry-form-section"><h3>{t('editor.basics')}</h3><div className="grid gap-4 sm:grid-cols-6">
      <label className="block sm:col-span-6">
        <span className="field-label">{t('topics.titlePlaceholder')} <span className="text-sage-500">*</span></span>
        <div className="flex gap-2">
          <input value={title} onChange={event => { setTitle(event.target.value); setSuggested(false) }}
            className="input" required maxLength={200} />
          <button type="button" onClick={() => void suggest()}
            disabled={!title.trim() || suggesting || (!!description.trim() && !!level)}
            className="btn-ghost h-[2.875rem] w-[3.25rem] shrink-0 overflow-hidden px-0"
            title={t('words.suggest')} aria-label={t('words.suggest')}>
            {suggesting ? <span className="ai-suggest-loader" aria-hidden="true"><span className="ai-suggest-trail"><span /><span /><span /></span></span> : <span aria-hidden="true">✨</span>}
          </button>
        </div>
      </label>
      {aiError && <div className="studio-error sm:col-span-6" role="alert">{aiError} <button type="button" className="btn-secondary" onClick={() => void suggest()}>{t('insights.retry')}</button> <Link to="/settings">{t('studio.settings')}</Link></div>}
      {suggested && <p className="text-xs text-sage-700 sm:col-span-6" role="status">{t('topics.suggestDone')}</p>}
      <label className="block sm:col-span-6">
        <span className="field-label">{t('topics.descPlaceholder')}</span>
        <textarea value={description} onChange={event => { setDescription(event.target.value); setSuggested(false) }}
          className="input min-h-28 resize-y" rows={4} maxLength={4000} />
      </label>
    </div>
    </section><section className="entry-form-section"><h3>{t('editor.classification')}</h3>
      <div className="space-y-5">
        <div><span className="field-label">{t('words.fields.level')}</span>
          <LevelCombobox value={level} onChange={value => { editRevision.current += 1; setLevel(value) }} />
        </div>
        <div><span className="field-label">{t('nav.labels')}</span>
          <div className="flex flex-wrap gap-2">
            {labels.length === 0 && <span className="text-sm text-slate-400">{t('topics.noAvailableLabels')}</span>}
            {labels.map(label => {
              const selected = labelIds.includes(label.id)
              return <button key={label.id} type="button" aria-pressed={selected}
                onClick={() => setLabelIds(current => selected ? current.filter(id => id !== label.id) : [...current, label.id])}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${selected ? 'border-sage-300 bg-sage-50 text-sage-800' : 'border-slate-200 bg-white text-slate-600 hover:border-sage-200 hover:bg-sage-50'}`}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: labelColor(label.color) }} />
                {label.name}{selected && <span aria-hidden="true">✓</span>}
              </button>
            })}
          </div>
        </div>
      </div>
    </section>
  </form>
}
