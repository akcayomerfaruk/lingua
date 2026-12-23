import { useId, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { wordsApi, type WordInput } from '../api/words'
import { topicsApi, type TopicInput } from '../api/topics'
import { useCreateWord } from '../hooks/useWords'
import { useCreateTopic } from '../hooks/useTopics'
import { useOperationNotification } from '../hooks/useOperationNotification'
import type { Language } from '../types'
import { EntryDialog } from './EntryDialog'
import { TopicForm } from './TopicForm'
import { WordForm } from './WordForm'
import { NavigationIcon } from './NavigationIcon'
import '../quick-add.css'

export type QuickAddKind = 'word' | 'topic'

/** `phoneLabel` is the shorter text for a phone; the button keeps its full name. */
export function QuickAddButton({
  label,
  phoneLabel,
  onClick,
}: {
  label: string
  phoneLabel?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="btn-primary spread-action notebook-add-button quick-add-primary"
      aria-label={phoneLabel && label}
      onClick={onClick}
    >
      <NavigationIcon name="plus" />
      {phoneLabel ? (
        <>
          <span className="add-label">{label}</span>
          <span className="add-label-phone">{phoneLabel}</span>
        </>
      ) : (
        label
      )}
    </button>
  )
}

export function QuickAddPanel({
  kind,
  course,
  onClose,
  onCreated,
}: {
  kind: QuickAddKind
  course: Language
  onClose: () => void
  onCreated?: (title: string) => void
}) {
  const { t } = useTranslation()
  const formId = useId()
  const cache = useQueryClient()
  const notify = useOperationNotification()
  const createWord = useCreateWord(course.id)
  const createTopic = useCreateTopic(course.id)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const submitting = useRef(false)
  const addAgain = useRef(false)
  const isWord = kind === 'word'

  function refresh() {
    void cache.invalidateQueries({ queryKey: ['languages', course.id] })
    void cache.invalidateQueries({ queryKey: ['learning-path', course.id, 'picker', kind] })
  }

  async function save(create: () => Promise<{ id: number }>, title: string) {
    if (submitting.current) return
    const repeat = addAgain.current
    submitting.current = true
    setBusy(true)
    setError(false)
    try {
      const created = await create()
      const api = isWord ? wordsApi : topicsApi
      refresh()
      notify(t('quickAdd.added', { title }), 'success', {
        label: t('languages.undo'),
        onClick: async () => {
          try {
            await api.remove(course.id, created.id)
            refresh()
            notify(t('quickAdd.undone'))
          } catch {
            notify(t('quickAdd.undoFailed'), 'error')
          }
        },
      })
      onCreated?.(title)
      if (repeat) setRevision((value) => value + 1)
      else onClose()
    } catch {
      setError(true)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  function saveWord(input: WordInput, startLearning: boolean) {
    void save(async () => {
      const word = await createWord.mutateAsync(input)
      if (startLearning) {
        try {
          await wordsApi.setStatus(course.id, word.id, 'learning')
        } catch {
          notify(t('desk.saveError'), 'warning')
        }
      }
      return word
    }, input.term)
  }

  function saveTopic(input: TopicInput) {
    void save(() => createTopic.mutateAsync(input), input.title)
  }

  return (
    <EntryDialog
      quickAdd
      entryKey={revision}
      busy={busy}
      onClose={onClose}
      title={t(isWord ? 'words.addTitle' : 'topics.addTitle')}
      eyebrow={t(isWord ? 'notebook.eyebrow' : 'topics.eyebrow')}
      draftConfirmation={
        isWord
          ? {
              kind: 'leave',
              title: t('library.wordUnsavedTitle'),
              message: t('library.wordUnsavedMessage'),
            }
          : undefined
      }
      footer={
        <div className="quick-add-actions">
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => (document.getElementById(formId) as HTMLFormElement).requestSubmit()}
          >
            {t('quickAdd.again')}
          </button>
          <button
            type="submit"
            form={formId}
            value="add"
            className="btn-primary quick-add-primary"
            disabled={busy}
          >
            <NavigationIcon name="plus" />
            {t(busy ? 'common.adding' : 'common.add')}
          </button>
        </div>
      }
    >
      {error && (
        <p role="alert" className="mb-3 text-rose-600">
          {t('desk.saveError')}
        </p>
      )}
      <div
        onSubmitCapture={(event) => {
          // Enter counts as the submit button; only "add another" submits without one.
          addAgain.current = !(event.nativeEvent as SubmitEvent).submitter
        }}
      >
        {isWord ? (
          <WordForm
            key={revision}
            quickAdd
            bare
            hideActions
            showStartLearning
            formId={formId}
            courseId={course.id}
            nativeLang={course.native_language}
            helperLangs={course.helper_languages}
            targetLang={course.target_language}
            submitLabel={t('common.add')}
            submitting={busy}
            onSubmit={saveWord}
          />
        ) : (
          <TopicForm
            key={revision}
            quickAdd
            formId={formId}
            courseId={course.id}
            onSubmit={saveTopic}
          />
        )}
      </div>
    </EntryDialog>
  )
}
