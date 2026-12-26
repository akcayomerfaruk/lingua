import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { LanguageBrief, Word } from '../types'
import { LoadingBar } from './LoadingBar'
import { WordNotebookDetail } from './NotebookDetail'
import { EntryDialog, EntryFormActions, EntryNavigation } from './EntryDialog'
import { EntryStudyLink } from './EntryStudyLink'

export function WordPreviewDrawer({
  word,
  loading,
  mode,
  navigating,
  editContent,
  editFormId,
  editSubmitting,
  meaningLangs,
  targetLang,
  position,
  total,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  onEdit,
  onCancelEdit,
  onDelete,
  onClose,
}: {
  word: Word | undefined
  loading: boolean
  mode: 'preview' | 'edit'
  navigating: boolean
  editContent?: ReactNode
  editFormId?: string
  editSubmitting?: boolean
  langCode?: string
  meaningLangs: LanguageBrief[]
  targetLang?: LanguageBrief
  position?: number
  total?: number
  hasPrevious: boolean
  hasNext: boolean
  onPrevious: () => void | Promise<void>
  onNext: () => void | Promise<void>
  onEdit: () => void
  onCancelEdit: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  return (
    <EntryDialog
      key={mode}
      form={mode === 'edit'}
      entryTitle={mode === 'preview'}
      title={mode === 'edit' ? t('words.editTitle') : (word?.term ?? t('editor.viewWord'))}
      subtitle={mode === 'preview' && position && total ? `${position} / ${total}` : undefined}
      eyebrow={mode === 'edit' ? undefined : t('notebook.entry')}
      busy={editSubmitting}
      onClose={onClose}
      entryKey={word?.id}
      navigation={
        mode === 'preview' ? (
          <EntryNavigation
            hasPrevious={hasPrevious}
            hasNext={hasNext}
            onPrevious={onPrevious}
            onNext={onNext}
            busy={navigating}
          />
        ) : undefined
      }
      footer={
        word &&
        (mode === 'edit' ? (
          <EntryFormActions
            formId={editFormId!}
            submitting={Boolean(editSubmitting)}
            submitLabel={t('common.save')}
            submittingLabel={t('common.saving')}
            onCancel={onCancelEdit}
          />
        ) : (
          <>
            <button type="button" className="entry-dialog-delete" onClick={onDelete}>
              {t('library.deleteWord')}
            </button>
            <button type="button" className="btn-ghost" onClick={onEdit}>
              {t('common.edit')}
            </button>
            <EntryStudyLink
              kind="word"
              id={word.id}
              title={word.term}
              status={word.learning_status}
              nextReview={word.next_review_date}
            />
          </>
        ))
      }
    >
      <LoadingBar active={loading} label={t('common.loading')} />
      {loading || !word ? (
        <div className="min-h-48" />
      ) : mode === 'edit' ? (
        editContent
      ) : (
        <div className="entry-reader" key={word.id}>
          <WordNotebookDetail word={word} meaningLangs={meaningLangs} targetLang={targetLang} />
        </div>
      )}
    </EntryDialog>
  )
}
