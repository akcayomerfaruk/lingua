import { useTranslation } from 'react-i18next'


export function StudioInputChoice({value, onChange, disabled, onHistory, historySelected = false}: {value: 'generate' | 'own'; onChange: (value: 'generate' | 'own') => void; disabled: boolean; onHistory?: () => void; historySelected?: boolean}) {
  const {t} = useTranslation()
  return <div className={`reading-entry ${onHistory ? 'listening-entry' : ''}`} role="group" aria-label={t('studio.inputChoice')}>
    {(['generate','own'] as const).map(option => <button type="button" key={option} disabled={disabled} aria-pressed={!historySelected && value === option} className={!historySelected && value === option ? 'is-active' : ''} onClick={() => onChange(option)}>
      <span aria-hidden="true">{option === 'generate' ? '✦' : '¶'}</span><strong>{t(`studio.input.${option}`)}</strong><small>{t(`studio.input.${option}Hint`)}</small>
    </button>)}
    {onHistory && <button type="button" disabled={disabled} aria-pressed={historySelected} className={historySelected ? 'is-active' : ''} onClick={onHistory}><span aria-hidden="true">◷</span><strong>{t('listening.history')}</strong><small>{t('listening.historyHint')}</small></button>}
  </div>
}
