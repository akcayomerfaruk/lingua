import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAccount } from '../hooks/useAccount'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { NavigationIcon } from './NavigationIcon'

export function SignOutButton() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const notify = useOperationNotification()
  const session = useAccount()
  const [busy, setBusy] = useState(false)
  const { key, state, pathname, search, hash } = useLocation()
  const requested = useRef(false)
  const confirmed = (state as { signOut?: boolean } | null)?.signOut === true

  const signOut = useEffectEvent(async () => {
    setBusy(true)
    try {
      await session?.signOut()
      // The next person signing in here starts at the beginning, not on this page.
      void navigate('/', { replace: true })
    } catch {
      setBusy(false)
      notify(t('account.signOutFailed'), 'error')
    }
  })

  // The page has let go of its unsaved work, or had none.
  useEffect(() => {
    if (!confirmed || !requested.current) return
    requested.current = false
    void signOut()
  }, [confirmed, key])

  if (!session) return null

  // A step to the same address asks the open page first, so its usual "unsaved work" question appears.
  function ask() {
    requested.current = true
    void navigate(
      { pathname, search, hash },
      { replace: true, state: { ...(state as object | null), signOut: true } },
    )
  }

  return (
    <button
      type="button"
      className="library-settings nav-control sign-out"
      disabled={busy}
      onClick={ask}
      aria-label={t('account.signOut')}
      title={`${t('account.signOut')} · ${session.account.email}`}
    >
      <span className="nav-control-icon">
        <NavigationIcon name="sign-out" />
      </span>
      <span className="nav-control-label">{t('account.signOut')}</span>
    </button>
  )
}
