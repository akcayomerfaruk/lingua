import { useTranslation } from 'react-i18next'
import { BackControl } from './BackControl'

export function StudyBackControl({to, state}: {to: string; state?: unknown}) {
  const {t} = useTranslation()
  return <BackControl className="study-back" to={to} state={state}>{t('common.back')}</BackControl>
}
