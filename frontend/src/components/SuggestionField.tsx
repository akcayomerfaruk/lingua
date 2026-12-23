import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'

/** The first field of a word or topic form, with the button that fills the other fields. */
export function SuggestionField({
  label,
  input,
  busy,
  error,
  onSuggest,
  onRestore,
}: {
  label: ReactNode
  input: InputHTMLAttributes<HTMLInputElement> & { value: string }
  busy: boolean
  error: unknown
  onSuggest: () => void
  /** Present while a suggestion stands in place of text the user wrote. */
  onRestore?: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const code =
    error instanceof ApiError
      ? (error.code ?? (typeof error.detail === 'string' ? error.detail : 'provider_unavailable'))
      : 'provider_unavailable'
  return (
    <div className="sm:col-span-6">
      <label className="field-label" htmlFor={id}>
        {label}
        <span className="text-sage-500"> *</span>
      </label>
      <div className="flex gap-2">
        <input {...input} id={id} className="input" required />
        <button
          type="button"
          onClick={onSuggest}
          disabled={!input.value.trim() || busy}
          className="btn-ghost entry-ai-button"
          aria-label={t('library.wordSuggestion')}
          aria-busy={busy}
        >
          <span className={busy ? 'invisible' : undefined}>{t('library.wordSuggestion')}</span>
          {busy && (
            <span className="ai-suggest-loader" aria-hidden="true">
              <span className="ai-suggest-trail">
                <span />
                <span />
                <span />
              </span>
            </span>
          )}
        </button>
      </div>
      {onRestore && !busy && (
        <button type="button" className="entry-restore" onClick={onRestore}>
          {t('library.restoreSuggestion')}
        </button>
      )}
      {!!error && (
        <div className="studio-error" role="alert">
          {t(`studio.errors.${code}`, { defaultValue: t('studio.errors.provider_unavailable') })}
          <button type="button" className="btn-secondary" disabled={busy} onClick={onSuggest}>
            {t('insights.retry')}
          </button>{' '}
          <Link to="/settings">{t('studio.settings')}</Link>
        </div>
      )}
    </div>
  )
}
