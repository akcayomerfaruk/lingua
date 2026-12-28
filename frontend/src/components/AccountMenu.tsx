import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAccount } from '../hooks/useAccount'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { NavigationIcon } from './NavigationIcon'
import { MenuOption, NotebookMenu } from './NotebookMenu'
import { UiLangMenuItem } from './UiLangDropdown'
import { usePhone } from '../hooks/useWideScreen'

/** Signs out once the open page has let go of its unsaved work. */
function useSignOut() {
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

  useEffect(() => {
    if (!confirmed || !requested.current) return
    requested.current = false
    void signOut()
  }, [confirmed, key])

  // A step to the same address asks the open page first, so its usual "unsaved work" question appears.
  function ask() {
    requested.current = true
    void navigate(
      { pathname, search, hash },
      { replace: true, state: { ...(state as object | null), signOut: true } },
    )
  }
  return { busy, ask }
}

/** Everything about the person rather than the notebook, behind one button. */
export function AccountMenu() {
  const { t } = useTranslation()
  const session = useAccount()
  const location = useLocation()
  const signOut = useSignOut()
  const phone = usePhone()
  const onSettings = location.pathname === '/settings'

  return (
    <NotebookMenu
      className="account-menu"
      triggerClass="account-trigger nav-control"
      label={t('account.menu')}
      panelLabel={t('account.menu')}
      busy={signOut.busy}
      trigger={
        <>
          <span className="nav-control-icon">
            <NavigationIcon name="account" />
          </span>
          <span className="nav-control-label">{t('account.menu')}</span>
        </>
      }
    >
      {(close) => (
        <>
          {session && <p className="account-email">{session.account.email}</p>}
          {phone && <UiLangMenuItem onPick={close} />}
          <section className="menu-group">
            <Link
              className="menu-option"
              to="/settings"
              state={
                onSettings
                  ? location.state
                  : {
                      settingsOrigin: {
                        key: location.key,
                        url: location.pathname + location.search + location.hash,
                      },
                    }
              }
              replace={onSettings}
              aria-current={onSettings ? 'page' : undefined}
              onClick={close}
            >
              <NavigationIcon name="settings" />
              <span>{t('studio.settings')}</span>
            </Link>
            {session && (
              <MenuOption
                icon={<NavigationIcon name="sign-out" />}
                disabled={signOut.busy}
                onSelect={() => {
                  close()
                  signOut.ask()
                }}
              >
                {t('account.signOut')}
              </MenuOption>
            )}
          </section>
        </>
      )}
    </NotebookMenu>
  )
}
