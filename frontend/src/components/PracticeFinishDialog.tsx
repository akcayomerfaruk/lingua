import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from './Modal'

export function PracticeFinishDialog({
  busy,
  error,
  onClose,
  onFinish,
}: {
  busy: boolean
  error?: string
  onClose: () => void
  onFinish: (archive: boolean) => void
}) {
  const { t } = useTranslation()
  const [archive, setArchive] = useState(false)
  return (
    <Modal title={t('studio.finish')} onClose={onClose} busy={busy} className="reading-dialog">
      <label className="reading-archive-option">
        <input
          type="checkbox"
          checked={archive}
          disabled={busy}
          onChange={(event) => setArchive(event.target.checked)}
        />
        <span>
          <strong>{t('reading.history.keep')}</strong>
          <small>{t('practiceArchive.keepHint')}</small>
        </span>
      </label>
      {error && (
        <p role="alert" className="reading-error">
          {error}
        </p>
      )}
      <div className="reading-exit-actions">
        <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>
          {t('reading.return')}
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={busy}
          onClick={() => onFinish(archive)}
        >
          {t('reading.history.finishAction')}
        </button>
      </div>
    </Modal>
  )
}
