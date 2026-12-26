import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setStudyProgressPrompt } from '../api/client'
import { ChoiceCards } from './ChoiceCards'
import { Modal } from './Modal'

type Answer = 'preserve' | 'reset'

export function StudyProgressPrompt() {
  const { t } = useTranslation()
  const [resolve, setResolve] = useState<((choice: Answer | null) => void) | null>(null)
  const [answer, setAnswer] = useState<Answer>('preserve')
  useEffect(
    () =>
      setStudyProgressPrompt(
        () =>
          new Promise((done) => {
            setAnswer('preserve')
            setResolve(() => done)
          }),
      ),
    [],
  )
  function choose(value: Answer | null) {
    resolve?.(value)
    setResolve(null)
  }
  return (
    resolve && (
      <Modal
        title={t('reliability.editTitle')}
        onClose={() => choose(null)}
        maxWidth="max-w-lg"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => choose(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn-primary" onClick={() => choose(answer)}>
              {t('common.save')}
            </button>
          </>
        }
      >
        <div className="dialog-stack">
          <p>{t('reliability.editHint')}</p>
          <ChoiceCards
            label={t('reliability.editTitle')}
            value={answer}
            onChange={setAnswer}
            choices={[
              {
                value: 'preserve',
                icon: 'check',
                title: t('reliability.keepProgress'),
                hint: t('reliability.keepProgressHint'),
              },
              {
                value: 'reset',
                icon: 'repeat',
                title: t('reliability.resetProgress'),
                hint: t('reliability.resetProgressHint'),
              },
            ]}
          />
        </div>
      </Modal>
    )
  )
}
