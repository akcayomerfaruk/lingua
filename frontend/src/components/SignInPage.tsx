import { useId, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { accountApi, type Account } from '../api/account'
import { useDocumentTitle } from '../hooks/usePageTitle'
import { UiLangDropdown } from './UiLangDropdown'
import '../notebook-message.css'
import '../account.css'

const MIN_PASSWORD_LENGTH = 12

const ERROR_KEYS: Record<string, string> = {
  invalid_credentials: 'account.invalidCredentials',
  email_taken: 'account.emailTaken',
  validation_error: 'account.invalidInput',
}

export function SignInPage({
  expired,
  onSignedIn,
}: {
  expired: boolean
  onSignedIn: (account: Account) => void
}) {
  const { t } = useTranslation()
  const [registering, setRegistering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const hintId = useId()
  useDocumentTitle(t(registering ? 'account.registerTitle' : 'account.signInTitle'))
  const submit = useMutation({
    mutationFn: () =>
      (registering ? accountApi.register : accountApi.login)(email.trim(), password),
    onSuccess: onSignedIn,
  })
  const code = submit.error instanceof ApiError ? submit.error.code : undefined

  function send(event: FormEvent) {
    event.preventDefault()
    if (!submit.isPending) submit.mutate()
  }

  function switchForm() {
    setRegistering((value) => !value)
    setPassword('')
    submit.reset()
  }

  return (
    <div className="notebook-app min-h-screen">
      <header className="notebook-masthead">
        <div className="notebook-container notebook-header account-header">
          <span className="notebook-brand">lingua</span>
          <UiLangDropdown />
        </div>
      </header>
      <main className="notebook-container account-main">
        <section className="notebook-page account-card">
          <div className="account-cover" aria-hidden="true">
            <AccountDrawing />
            <p>{t('notebook.footer')}</p>
          </div>
          <div className="account-form">
            <h1>{t(registering ? 'account.registerTitle' : 'account.signInTitle')}</h1>
            <p className="account-intro">
              {t(registering ? 'account.registerIntro' : 'account.signInIntro')}
            </p>
            {expired && !registering && (
              <p role="status" className="account-notice">
                {t('account.expired')}
              </p>
            )}
            <form onSubmit={send}>
              <label className="block">
                <span className="field-label">{t('account.email')}</span>
                <input
                  className="input"
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="block">
                <span className="field-label">{t('account.password')}</span>
                <input
                  className="input"
                  type="password"
                  name="password"
                  required
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  minLength={registering ? MIN_PASSWORD_LENGTH : undefined}
                  aria-describedby={registering ? hintId : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              {registering && (
                <p id={hintId} className="account-hint">
                  {t('account.passwordHint', { count: MIN_PASSWORD_LENGTH })}
                </p>
              )}
              {submit.isError && (
                <p role="alert" className="account-error">
                  {t(ERROR_KEYS[code ?? ''] ?? 'account.failed')}
                </p>
              )}
              <button type="submit" className="btn-primary" disabled={submit.isPending}>
                {t(
                  submit.isPending
                    ? 'common.loading'
                    : registering
                      ? 'account.register'
                      : 'account.signIn',
                )}
              </button>
            </form>
            <p className="account-switch">
              {t(registering ? 'account.haveAccount' : 'account.noAccount')}{' '}
              <button type="button" onClick={switchForm}>
                {t(registering ? 'account.signIn' : 'account.register')}
              </button>
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

/** A notebook with a word card and a speech bubble, in the drawing language of the study cards. */
function AccountDrawing() {
  return (
    <svg
      viewBox="0 0 220 180"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform="rotate(-5 110 100)">
        <rect
          x="62"
          y="24"
          width="106"
          height="140"
          rx="10"
          className="illustration-ink"
          opacity=".25"
        />
        <rect x="54" y="18" width="106" height="140" rx="10" className="illustration-paper" />
        <path
          d="M64 18h10v140H64a10 10 0 0 1-10-10V28a10 10 0 0 1 10-10Z"
          className="illustration-ink"
        />
        <path d="M130 18h16v38l-8-7-8 7V18Z" className="illustration-ink" />
        <path d="M90 76h52" />
        <path d="M90 94h54m-54 16h40m-40 16h48" opacity=".35" />
      </g>
      <g transform="rotate(8 180 62)">
        <rect
          x="152"
          y="38"
          width="58"
          height="46"
          rx="10"
          fill="var(--spread-sand)"
          stroke="var(--color-white)"
        />
        <text x="181" y="70" textAnchor="middle" fill="var(--spread-sand-dark)" stroke="none">
          Aa
        </text>
      </g>
      <path
        d="M20 96h42a10 10 0 0 1 10 10v16a10 10 0 0 1-10 10H40l-14 11 2-11h-8a10 10 0 0 1-10-10v-16a10 10 0 0 1 10-10Z"
        fill="var(--spread-clay-ink)"
        stroke="var(--color-white)"
      />
      <path d="M25 110h32m-32 9h20" className="illustration-light" />
    </svg>
  )
}
