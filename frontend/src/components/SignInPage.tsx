import { useId, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { accountApi, type Account } from '../api/account'
import { useDocumentTitle } from '../hooks/usePageTitle'
import { UiLangDropdown } from './UiLangDropdown'
import '../account.css'

const MIN_PASSWORD_LENGTH = 12

const ERROR_KEYS: Record<string, string> = {
  invalid_credentials: 'account.invalidCredentials',
  email_taken: 'account.emailTaken',
  validation_error: 'account.invalidInput',
}

export function SignInPage({ expired, onSignedIn }: { expired: boolean; onSignedIn: (account: Account) => void }) {
  const { t } = useTranslation()
  const [registering, setRegistering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const hintId = useId()
  useDocumentTitle(t(registering ? 'account.registerTitle' : 'account.signInTitle'))
  const submit = useMutation({
    mutationFn: () => (registering ? accountApi.register : accountApi.login)(email.trim(), password),
    onSuccess: onSignedIn,
  })
  const code = submit.error instanceof ApiError ? submit.error.code : undefined

  function send(event: FormEvent) {
    event.preventDefault()
    if (!submit.isPending) submit.mutate()
  }

  function switchForm() {
    setRegistering(value => !value)
    setPassword('')
    submit.reset()
  }

  return <div className="notebook-app min-h-screen">
    <header className="notebook-masthead"><div className="notebook-container notebook-header account-header">
      <span className="notebook-brand">lingua</span>
      <UiLangDropdown/>
    </div></header>
    <main className="notebook-container account-main">
      <section className="notebook-page account-card">
        <h1>{t(registering ? 'account.registerTitle' : 'account.signInTitle')}</h1>
        <p className="account-intro">{t(registering ? 'account.registerIntro' : 'account.signInIntro')}</p>
        {expired && !registering && <p role="status" className="account-notice">{t('account.expired')}</p>}
        <form onSubmit={send}>
          <label className="block"><span className="field-label">{t('account.email')}</span>
            <input className="input" type="email" name="email" autoComplete="username" required maxLength={254}
              value={email} onChange={event => setEmail(event.target.value)}/>
          </label>
          <label className="block"><span className="field-label">{t('account.password')}</span>
            <input className="input" type="password" name="password" required
              autoComplete={registering ? 'new-password' : 'current-password'}
              minLength={registering ? MIN_PASSWORD_LENGTH : undefined}
              aria-describedby={registering ? hintId : undefined}
              value={password} onChange={event => setPassword(event.target.value)}/>
          </label>
          {registering && <p id={hintId} className="account-hint">{t('account.passwordHint', {count: MIN_PASSWORD_LENGTH})}</p>}
          {submit.isError && <p role="alert" className="account-error">{t(ERROR_KEYS[code ?? ''] ?? 'account.failed')}</p>}
          <button type="submit" className="btn-primary" disabled={submit.isPending}>
            {t(submit.isPending ? 'common.loading' : registering ? 'account.register' : 'account.signIn')}
          </button>
        </form>
        <p className="account-switch">{t(registering ? 'account.haveAccount' : 'account.noAccount')}{' '}
          <button type="button" onClick={switchForm}>{t(registering ? 'account.signIn' : 'account.register')}</button>
        </p>
      </section>
    </main>
  </div>
}
