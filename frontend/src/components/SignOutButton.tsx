import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useAccount } from '../hooks/useAccount'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { NavigationIcon } from './NavigationIcon'

export function SignOutButton() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const notify = useOperationNotification()
  const session = useAccount()
  const [busy, setBusy] = useState(false)
  if (!session) return null

  async function signOut() {
    setBusy(true)
    try {
      await session!.signOut()
      // The next person signing in here starts at the beginning, not on this page.
      void navigate('/', { replace: true })
    } catch {
      setBusy(false)
      notify(t('account.signOutFailed'), 'error')
    }
  }

  return <button type="button" className="library-settings nav-control" disabled={busy} onClick={() => void signOut()}
    aria-label={t('account.signOut')} title={`${t('account.signOut')} · ${session.account.email}`}>
    <span className="nav-control-icon"><NavigationIcon name="sign-out"/></span>
    <span className="nav-control-label">{t('account.signOut')}</span>
  </button>
}
