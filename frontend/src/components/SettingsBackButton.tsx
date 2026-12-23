import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BackControl } from './BackControl'

export function SettingsBackButton() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const origin = location.state?.settingsOrigin
  const validOrigin =
    typeof origin?.url === 'string' &&
    origin.url.startsWith('/') &&
    !origin.url.startsWith('//') &&
    !origin.url.startsWith('/settings')
  function back() {
    if (validOrigin && window.history.state?.idx > 0) navigate(-1)
    else navigate(validOrigin ? origin.url : '/languages', { replace: true })
  }
  return (
    <BackControl className="settings-back" onClick={back}>
      {t('common.back')}
    </BackControl>
  )
}
