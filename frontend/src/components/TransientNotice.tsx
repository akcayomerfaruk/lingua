import { useEffect, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Modal } from './Modal'


export function TransientNotice({active, allowLeave}: {active: boolean; allowLeave?: () => boolean}) {
  const {t} = useTranslation()
  const blocker = useBlocker(() => active && !allowLeave?.())
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {if(active) {event.preventDefault(); event.returnValue = ''}}
    const expire = () => setExpired(true)
    window.addEventListener('beforeunload',warn)
    window.addEventListener('lingua:practice-expired',expire)
    return () => {window.removeEventListener('beforeunload',warn); window.removeEventListener('lingua:practice-expired',expire)}
  },[active])
  return <><p role={expired ? 'alert' : undefined} className="studio-note">{t(expired ? 'reliability.expired' : 'reliability.transientHint')} {!expired && t('reliability.receiptHint')}</p>
    {blocker.state === 'blocked' && <Modal title={t('reliability.leaveTitle')} onClose={() => blocker.reset()}>
      <p>{t('reliability.leaveHint')}</p><div className="studio-actions"><button className="btn-primary" onClick={() => blocker.reset()}>{t('reliability.stay')}</button><button className="btn-secondary" onClick={() => blocker.proceed()}>{t('reliability.leave')}</button></div>
    </Modal>}
  </>
}
