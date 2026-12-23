import { useTranslation } from 'react-i18next'
import { BackControl } from './BackControl'

export function StudyBackControl({
  to,
  state,
  label,
}: {
  to: string
  state?: unknown
  label?: string
}) {
  const { t } = useTranslation()
  return (
    <BackControl className="study-back" to={to} state={state}>
      {label ?? t('common.back')}
    </BackControl>
  )
}
