import { useId, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { wordsApi, type WordInput } from '../api/words'
import { topicsApi, type TopicInput } from '../api/topics'
import { useCreateWord } from '../hooks/useWords'
import { useCreateTopic } from '../hooks/useTopics'
import { useOperationNotification } from '../hooks/useOperationNotification'
import type { Language } from '../types'
import { EntryDialog, EntryFormActions } from './EntryDialog'
import { TopicForm } from './TopicForm'
import { WordForm } from './WordForm'
import { NavigationIcon } from './NavigationIcon'
import '../quick-add.css'
import { ErrorNotice } from './ErrorNotice'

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
  startLearning = false,
}: {
  kind: QuickAddKind
  course: Language
  onClose: () => void
  onCreated?: (title: string) => void
  /** On the study pages a new entry belongs among those being learned. */
  startLearning?: boolean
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

  async function begin(setStatus: () => Promise<unknown>) {
    try {
      await setStatus()
    } catch {
      notify(t('desk.saveError'), 'warning')
    }
  }

  function saveWord(input: WordInput, chosen: boolean) {
    void save(async () => {
      const { id } = await createWord.mutateAsync(input)
      if (startLearning || chosen) await begin(() => wordsApi.setStatus(course.id, id, 'learning'))
    }, input.term)
  }

  function saveTopic(input: TopicInput) {
    void save(async () => {
      const { id } = await createTopic.mutateAsync(input)
      if (startLearning) await begin(() => topicsApi.update(course.id, id, { status: 'learning' }))
    }, input.title)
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
        <EntryFormActions
          formId={formId}
          submitting={busy}
          submitLabel={t('common.add')}
          submittingLabel={t('common.adding')}
          onCancel={onClose}
        />
      }
    >
      {error && <ErrorNotice>{t('desk.saveError')}</ErrorNotice>}
      {isWord ? (
        <WordForm
          quickAdd
          bare
          hideActions
          showStartLearning={!startLearning}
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
