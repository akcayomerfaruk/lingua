import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import { FEW_CALLS, setCallsLeft, useCallsLeft } from '../lib/aiCalls'
import { BackControl } from './BackControl'

/** The way back from a study page and, in the same line, a warning when few AI calls are left. */
export function StudyBackControl({
  label,
  ...way
}: { label?: string } & ({ to: string; state?: unknown } | { onClick: () => void })) {
  const { t } = useTranslation()
  const left = useCallsLeft()
  const { data } = useQuery({
    queryKey: ['ai-usage'],
    queryFn: () => api.get<{ limit: number; left: number }>('/api/ai/usage'),
    staleTime: 0,
    retry: false,
  })
  useEffect(() => {
    if (data) setCallsLeft(data.left)
  }, [data])
  return (
    <div className="study-way">
      <BackControl className="study-back" {...way}>
        {label ?? t('common.back')}
      </BackControl>
      {left !== undefined && left <= FEW_CALLS && (
        <p role="status">
          {left ? t('studio.callsLeft', { count: left }) : t('studio.noCallsLeft')}
        </p>
      )}
    </div>
  )
}
