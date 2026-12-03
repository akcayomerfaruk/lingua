import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'

export function NotebookLoadError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  function retry() {
    onRetry()
    void queryClient.invalidateQueries({ queryKey: ['health'], exact: true })
  }

  return <section className="notebook-load-error" aria-busy={retrying}>
    <span className="notebook-load-error-icon"><NavigationIcon name="notebooks" /></span>
    <div>
      <div role="alert">
        <h2>{t('desk.notebooksLoadTitle')}</h2>
        <p>{t('desk.notebooksLoadHint')}</p>
      </div>
      <button type="button" className="btn-primary" disabled={retrying} onClick={retry}>
        <NavigationIcon name="repeat" />
        {t(retrying ? 'common.loading' : 'insights.retry')}
      </button>
    </div>
  </section>
}
