import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setStudyProgressPrompt } from '../api/client'
import { Modal } from './Modal'

export function StudyProgressPrompt() {
  const { t } = useTranslation()
  const [resolve, setResolve] = useState<((choice: 'preserve' | 'reset' | null) => void) | null>(
    null,
  )
  useEffect(
    () => setStudyProgressPrompt(() => new Promise((answer) => setResolve(() => answer))),
    [],
  )
  function choose(value: 'preserve' | 'reset' | null) {
    resolve?.(value)
    setResolve(null)
  }
  return (
    resolve && (
      <Modal title={t('reliability.editTitle')} onClose={() => choose(null)}>
        <p>{t('reliability.editHint')}</p>
        <div className="studio-actions justify-end">
          <button className="btn-ghost" onClick={() => choose(null)}>
            {t('common.cancel')}
          </button>
          <button className="btn-secondary" onClick={() => choose('preserve')}>
            {t('reliability.keepProgress')}
          </button>
          <button className="btn-primary" onClick={() => choose('reset')}>
            {t('reliability.resetProgress')}
          </button>
        </div>
      </Modal>
    )
  )
}
