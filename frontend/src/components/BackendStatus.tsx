import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { isJava } from '../api/backend'
import { api } from '../api/client'


export function BackendStatus() {
  const { t } = useTranslation()
  const { isError } = useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<{ status: string }>(isJava ? '/actuator/health' : '/health'),
  })

  // Backend calisiyorken sessiz kal; sadece kapaliyken uyari goster.
  if (!isError) return null

  return (
    <div className="backend-offline">
      <span aria-hidden="true" />
      {t('backend.offline')}
    </div>
  )
}
