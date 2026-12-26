import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { NavigationIcon } from './NavigationIcon'

export function BackendStatus() {
  const { t } = useTranslation()
  const { isError } = useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<{ status: string }>('/actuator/health'),
  })

  if (!isError) return null

  return (
    <div className="backend-offline" role="status">
      <NavigationIcon name="offline" />
      {t('backend.offline')}
    </div>
  )
}
