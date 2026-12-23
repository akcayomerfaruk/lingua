import { useId, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { wordsApi, type WordInput } from '../api/words'
import type { TopicInput } from '../api/topics'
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const submitting = useRef(false)
  const isWord = kind === 'word'

  function refresh() {
    void cache.invalidateQueries({ queryKey: ['languages', course.id] })
    void cache.invalidateQueries({ queryKey: ['learning-path', course.id, 'picker', kind] })
  }

  async function save(create: () => Promise<unknown>, title: string) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError(false)
    try {
      await create()
      refresh()
      notify(t('quickAdd.added', { title }))
      onCreated?.(title)
      onClose()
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
    }, input.term)
  }

  function saveTopic(input: TopicInput) {
    void save(() => createTopic.mutateAsync(input), input.title)
  }

  return (
    <EntryDialog
      quickAdd
      busy={busy}
      onClose={onClose}
      title={t(isWord ? 'words.addTitle' : 'topics.addTitle')}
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
        <button
          type="submit"
          form={formId}
          className="btn-primary quick-add-primary"
          disabled={busy}
        >
          <NavigationIcon name="plus" />
          {t(busy ? 'common.adding' : 'common.add')}
        </button>
      }
    >
      {error && (
        <p role="alert" className="mb-3 text-rose-600">
          {t('desk.saveError')}
        </p>
      )}
      {isWord ? (
        <WordForm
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
        <TopicForm quickAdd formId={formId} courseId={course.id} onSubmit={saveTopic} />
      )}
    </EntryDialog>
  )
}
