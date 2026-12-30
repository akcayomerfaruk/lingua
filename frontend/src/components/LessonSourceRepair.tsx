import { useId, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { topicsApi } from '../api/topics'
import { wordsApi } from '../api/words'
import type { EntryKind, Language } from '../types'
import { ErrorNotice } from './ErrorNotice'
import { Modal } from './Modal'
import { SenseCards, type Sense } from './SensePicker'
import { SpellingCorrection } from './SpellingCorrection'

/** Adds the meaning or the description a lesson cannot be made without. */
export function LessonSourceRepair({
  kind,
  course,
  entryId,
  onClose,
  onSaved,
}: {
  kind: EntryKind
  course: Language
  entryId: number
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [suggestError, setSuggestError] = useState('')
  const [senses, setSenses] = useState<Sense[]>([])
  const [correction, setCorrection] = useState<string | null>(null)
  const formId = useId()
  const isWord = kind === 'word'
  const entry = useQuery({
    queryKey: ['languages', course.id, 'repair-entry', kind, entryId],
    queryFn: () =>
      isWord
        ? wordsApi.get(course.id, entryId).then((word) => word.term)
        : topicsApi.get(course.id, entryId).then((topic) => topic.title),
  })
  /** Only on request: it is an AI call. */
  async function suggest() {
    if (!entry.data || suggesting) return
    setSuggesting(true)
    setSuggestError('')
    try {
      if (isWord) {
        const result = await wordsApi.suggest(course.id, entry.data)
        const found = result.senses.flatMap((sense) => {
          const meaning = sense.meanings?.[course.native_language.id]
          return meaning ? [{ meaning, part: sense.part_of_speech ?? undefined }] : []
        })
        setSenses(found)
        setCorrection(found.length ? (result.corrected_term ?? null) : null)
        if (found.length) setText((current) => current.trim() || found[0].meaning)
      } else {
        const found = await topicsApi.suggest(course.id, { title: entry.data })
        setCorrection(found.corrected_title ?? null)
        setText(found.description)
      }
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined
      setSuggestError(
        t(`studio.errors.${code}`, { defaultValue: t('studio.errors.provider_unavailable') }),
      )
    } finally {
      setSuggesting(false)
    }
  }
  const title = t(isWord ? 'lessonNotebook.addMeaning' : 'lessonNotebook.addDescription')
  async function save() {
    const value = text.trim()
    if (!value || saving) return
    setSaving(true)
    setFailed(false)
    try {
      if (isWord) {
        const word = await wordsApi.get(course.id, entryId)
        const meaning = { language_id: course.native_language.id, value }
        await wordsApi.update(course.id, entryId, {
          ...(correction && { term: correction.toLowerCase() }),
          meanings: [
            ...word.meanings.filter((item) => item.language_id !== meaning.language_id),
            meaning,
          ],
        })
      } else {
        await topicsApi.update(course.id, entryId, {
          ...(correction && { title: correction }),
          description: value,
        })
      }
      void qc.invalidateQueries({ queryKey: ['learning-path', course.id] })
      void qc.invalidateQueries({ queryKey: ['languages', course.id, isWord ? 'words' : 'topics'] })
      onSaved()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={saving}
      inertBackground
      footer={
        <>
          <button type="button" className="btn-ghost" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            form={formId}
            className="btn-primary"
            disabled={!text.trim() || saving}
          >
            {t(saving ? 'common.saving' : 'common.save')}
          </button>
        </>
      }
    >
      <form
        id={formId}
        className="dialog-stack"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <div className="entry-card">
          <div className="entry-card-heading">
            <p className="entry-detail-title" lang={course.target_language.code} dir="auto">
              {entry.data ?? '\u00a0'}
            </p>
            <button
              type="button"
              className="btn-secondary"
              disabled={!entry.data || suggesting || saving}
              aria-busy={suggesting}
              onClick={() => void suggest()}
            >
              {t(suggesting ? 'common.loading' : 'library.wordSuggestion')}
            </button>
          </div>
        </div>
        {suggestError && <ErrorNotice>{suggestError}</ErrorNotice>}
        {correction && entry.data && (
          <section className="spelling-offer">
            <h3 className="book-kicker">{t('words.didYouMean')}</h3>
            <SpellingCorrection from={entry.data} to={correction} />
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setCorrection(null)
                if (isWord) {
                  // They were the meanings of the other word.
                  if (senses.some((sense) => sense.meaning === text)) setText('')
                  setSenses([])
                }
              }}
            >
              {t('words.keepMine')}
            </button>
          </section>
        )}
        {senses.length > 1 && (
          <SenseCards
            senses={senses}
            value={senses.findIndex((sense) => sense.meaning === text)}
            onChange={(index) => setText(senses[index].meaning)}
          />
        )}
        <label>
          <span className="field-label">
            {isWord
              ? t('words.meaningIn', { lang: course.native_language.native_name })
              : t('topics.descPlaceholder')}
          </span>
          {isWord ? (
            <input
              className="input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
            />
          ) : (
            <textarea
              className="input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={5}
              maxLength={4000}
              required
            />
          )}
        </label>
        {failed && <ErrorNotice>{t('desk.saveError')}</ErrorNotice>}
      </form>
    </Modal>
  )
}
