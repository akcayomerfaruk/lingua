import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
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
  const qc = useQueryClient()
  return <WordFormDrawer eyebrow={t('notebook.eyebrow')} title={t('words.addTitle')}
    formId={formId} submitting={createWord.isPending} submitLabel={t('words.add')}
    submittingLabel={t('common.adding')} onClose={onClose}>
    {createWord.isError && <p role="alert" className="mb-3 text-rose-600">{t('desk.saveError')}</p>}
    <WordForm bare hideActions formId={formId} courseId={course.id}
      nativeLang={course.native_language} helperLangs={course.helper_languages}
      targetLang={course.target_language} submitLabel={t('words.add')} submitting={createWord.isPending}
      showStartLearning={showStartLearning} onSubmit={(input, startLearning) => createWord.mutate(input, {
        onSuccess: word => {
          void qc.invalidateQueries({queryKey: ['learning-path', course.id, 'words']})
          onCreated(word, startLearning)
          onClose()
        },
      })} />
  </WordFormDrawer>
}
