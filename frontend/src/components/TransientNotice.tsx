import { useEffect, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ConfirmationDialog } from './ConfirmationDialog'

export function TransientNotice({
  active,
  allowLeave,
  draft = false,
}: {
  active: boolean
  allowLeave?: () => boolean
  draft?: boolean
}) {
  const { t } = useTranslation()
  const blocker = useBlocker(() => active && !allowLeave?.())
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (active && !allowLeave?.()) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    const expire = () => setExpired(true)
    window.addEventListener('beforeunload', warn)
    window.addEventListener('vocafolio:practice-expired', expire)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('vocafolio:practice-expired', expire)
    }
  }, [active, allowLeave])
  return (
    <>
      {!draft && (
        <div className="session-notice">
          <p role={expired ? 'alert' : undefined}>
            {t(expired ? 'reliability.expired' : 'writingReview.temporaryHint')}
          </p>
          {!expired && (
            <details>
              <summary>{t('writingReview.storageDetails')}</summary>
              <p>
                {t('reliability.transientHint')} {t('reliability.receiptHint')}
              </p>
            </details>
          )}
        </div>
      )}
      {blocker.state === 'blocked' && (
        <ConfirmationDialog
          kind="leave"
          confirmLabel={draft ? undefined : t('reliability.leave')}
          cancelLabel={draft ? undefined : t('reading.return')}
          title={t(draft ? 'reliability.discardDraft' : 'reliability.leaveTitle')}
          onConfirm={() => blocker.proceed()}
          onCancel={() => blocker.reset()}
        >
          <p>{t(draft ? 'reliability.unsaved' : 'reliability.leaveHint')}</p>
        </ConfirmationDialog>
      )}
    </>
  )
}
