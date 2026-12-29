import { useId, useRef, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { accountApi, type Account } from '../api/account'
import { useDocumentTitle } from '../hooks/usePageTitle'
import { Brand } from './Brand'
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
  const [visible, setVisible] = useState(false)
  const passwordId = useId()
  const form = useRef<HTMLFormElement>(null)
  useDocumentTitle(t(registering ? 'account.registerTitle' : 'account.signInTitle'))
  const submit = useMutation({
    mutationFn: () =>
      (registering ? accountApi.register : accountApi.login)(email.trim(), password),
    onSuccess: onSignedIn,
    onError: (error) => {
      const code = (error instanceof ApiError && error.code) || ''
      const field = form.current?.elements.namedItem(
        code === 'email_taken' ? 'email' : 'password',
      ) as HTMLInputElement | null
      // FieldMessage shows it; cleared at once, so that the form can be sent again.
      field?.setCustomValidity(t(ERROR_KEYS[code] ?? 'account.failed'))
      field?.reportValidity()
      field?.setCustomValidity('')
    },
  })

  function send(event: FormEvent) {
    event.preventDefault()
    if (!submit.isPending) submit.mutate()
  }

  function switchForm() {
    setRegistering((value) => !value)
    setPassword('')
    setVisible(false)
    submit.reset()
  }

  return (
    <div className="notebook-app min-h-screen">
      <header className="notebook-masthead">
        <div className="notebook-container notebook-header account-header">
          <span className="notebook-brand">
            <Brand />
          </span>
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
            <form ref={form} onSubmit={send}>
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
              <div>
                <label className="field-label" htmlFor={passwordId}>
                  {t('account.password')}
                </label>
                <div className="account-password">
                  <input
                    id={passwordId}
                    className="input"
                    type={visible ? 'text' : 'password'}
                    name="password"
                    required
                    autoComplete={registering ? 'new-password' : 'current-password'}
                    autoCapitalize="none"
                    spellCheck={false}
                    minLength={registering ? MIN_PASSWORD_LENGTH : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={t(visible ? 'account.hidePassword' : 'account.showPassword')}
                    title={t(visible ? 'account.hidePassword' : 'account.showPassword')}
                    onClick={() => setVisible((value) => !value)}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
                      <circle cx="12" cy="12" r="2.8" />
                      {visible && <path d="M4.5 19.5l15-15" />}
                    </svg>
                  </button>
                </div>
              </div>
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
