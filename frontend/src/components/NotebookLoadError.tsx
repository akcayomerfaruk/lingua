import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { NotebookMessage } from './NotebookMessage'
import { NavigationIcon } from './NavigationIcon'

export function NotebookLoadError({
  onRetry,
  retrying,
}: {
  onRetry: () => void
  retrying: boolean
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  function retry() {
    onRetry()
    void queryClient.invalidateQueries({ queryKey: ['health'], exact: true })
  }

  return (
    <NotebookMessage
      art="error"
      role="alert"
      busy={retrying}
      title={t('desk.notebooksLoadTitle')}
      text={t('desk.notebooksLoadHint')}
    >
      <button type="button" className="btn-primary" disabled={retrying} onClick={retry}>
        <NavigationIcon name="repeat" />
        {t(retrying ? 'common.loading' : 'insights.retry')}
      </button>
    </NotebookMessage>
  )
}
