import { useEffect, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ConfirmationDialog } from './ConfirmationDialog'


export function TransientNotice({active, allowLeave, draft = false, compact = false}: {active: boolean; allowLeave?: () => boolean; draft?: boolean; compact?: boolean}) {
  const {t} = useTranslation()
  const blocker = useBlocker(() => active && !allowLeave?.())
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {if(active && !allowLeave?.()) {event.preventDefault(); event.returnValue = ''}}
    const expire = () => setExpired(true)
    window.addEventListener('beforeunload',warn)
    window.addEventListener('lingua:practice-expired',expire)
    return () => {window.removeEventListener('beforeunload',warn); window.removeEventListener('lingua:practice-expired',expire)}
  },[active, allowLeave])
  return <>{!draft && <><p role={expired ? 'alert' : undefined} className="studio-note">{t(expired ? 'reliability.expired' : compact ? 'writingReview.temporaryHint' : 'reliability.transientHint')} {!expired && !compact && t('reliability.receiptHint')}</p>
    {compact && !expired && <details className="writing-storage-details"><summary>{t('writingReview.storageDetails')}</summary><p className="studio-note">{t('reliability.transientHint')} {t('reliability.receiptHint')}</p></details>}</>}
    {blocker.state === 'blocked' && <ConfirmationDialog kind="leave" confirmLabel={draft ? undefined : t('reliability.leave')} cancelLabel={draft ? undefined : t('reading.return')}
      title={t(draft ? 'reliability.discardDraft' : 'reliability.leaveTitle')} onConfirm={() => blocker.proceed()} onCancel={() => blocker.reset()}>
      <p>{t(draft ? 'reliability.unsaved' : 'reliability.leaveHint')}</p>
    </ConfirmationDialog>}
  </>
}
