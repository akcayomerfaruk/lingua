import { useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { accountApi, type Account } from '../api/account'
import { onSessionEnded } from '../api/session'
import { AccountContext } from '../hooks/useAccount'
import { LoadingState } from './LoadingBar'
import { NotebookLoadError } from './NotebookLoadError'
import { SignInPage } from './SignInPage'

const KEY = ['account']

/**
 * Shows the app to a signed-in user and the sign-in page to everybody else. The address stays
 * the same, so signing in again after the session ended leads back to the same page.
 */
export function AccountGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const {
    data: account,
    isPending,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: KEY,
    queryFn: accountApi.me,
    staleTime: Infinity,
    retry: false,
  })
  const [expired, setExpired] = useState(false)

  useEffect(
    () =>
      onSessionEnded(() => {
        // Also called on the first visit, when there was no session to end.
        if (!cache.getQueryData(KEY)) return
        setExpired(true)
        cache.setQueryData(KEY, null)
      }),
    [cache],
  )

  /** Nothing loaded for one account may be shown to the next one. */
  function change(next: Account | null) {
    cache.removeQueries({ predicate: (query) => query.queryKey[0] !== KEY[0] })
    setExpired(false)
    cache.setQueryData(KEY, next)
  }

  if (isPending) return <LoadingState label={t('common.loading')} />
  if (isError)
    return (
      <main className="notebook-container py-8">
        <NotebookLoadError retrying={isFetching} onRetry={() => void refetch()} />
      </main>
    )
  if (!account) return <SignInPage expired={expired} onSignedIn={change} />
  return (
    <AccountContext.Provider
      value={{
        account,
        signOut: async () => {
          await accountApi.logout()
          change(null)
        },
      }}
    >
      {children}
    </AccountContext.Provider>
  )
}
