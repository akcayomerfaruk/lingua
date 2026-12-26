import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'

/** What went wrong and, beside it, what to do about it. Every message within a page or a dialog. */
export function ErrorNotice({
  children,
  onRetry,
  action,
}: {
  children: ReactNode
  onRetry?: () => void
  /** Another way out than trying again. */
  action?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="error-notice">
      <NavigationIcon name="info" />
      <p>{children}</p>
      {action}
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          {t('insights.retry')}
        </button>
      )}
    </div>
  )
}
