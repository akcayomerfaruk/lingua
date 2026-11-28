import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateWord } from '../hooks/useWords'
import type { Language, Word } from '../types'
import { WordForm } from './WordForm'
import { WordFormDrawer } from './WordFormDrawer'


export function AddWordDialog({course, onClose, onCreated, showStartLearning = false}: {
  course: Language; onClose: () => void; onCreated: (word: Word, startLearning: boolean) => void
  showStartLearning?: boolean
}) {
  const {t} = useTranslation()
  const formId = useId()
  const createWord = useCreateWord(course.id)
  return <WordFormDrawer eyebrow={t('notebook.eyebrow')} title={t('words.addTitle')}
    formId={formId} submitting={createWord.isPending} submitLabel={t('words.add')}
    submittingLabel={t('common.adding')} onClose={onClose}
    draftConfirmation={{
      title:t('library.wordUnsavedTitle'), message:t('library.wordUnsavedMessage'),
      confirmLabel:t('library.wordDiscard'), cancelLabel:t('library.wordKeepEditing'),
    }}>
    {createWord.isError && <p role="alert" className="mb-3 text-rose-600">{t('desk.saveError')}</p>}
    <WordForm bare hideActions formId={formId} courseId={course.id}
      nativeLang={course.native_language} helperLangs={course.helper_languages}
      targetLang={course.target_language} submitLabel={t('words.add')} submitting={createWord.isPending}
      showStartLearning={showStartLearning} onSubmit={(input, startLearning) => createWord.mutate(input, {
        onSuccess: word => {
          onCreated(word, startLearning)
          onClose()
        },
      })} />
  </WordFormDrawer>
}
