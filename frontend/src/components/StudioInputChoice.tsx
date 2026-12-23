import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'

export function StudioInputChoice({
  value,
  onChange,
  disabled,
  sound = false,
}: {
  value: 'generate' | 'own'
  onChange: (value: 'generate' | 'own') => void
  disabled: boolean
  sound?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="reading-entry" role="group" aria-label={t('studio.inputChoice')}>
      {(['generate', 'own'] as const).map((option) => (
        <button
          type="button"
          key={option}
          disabled={disabled}
          aria-pressed={value === option}
          className={value === option ? 'is-active' : ''}
          onClick={() => onChange(option)}
        >
          <span>
            <NavigationIcon name={option === 'generate' ? 'study' : 'notebooks'} />
          </span>
          <strong>{t(`studio.input.${option}`)}</strong>
          <small>{t(sound ? `sound.${option}Hint` : `studio.input.${option}Hint`)}</small>
        </button>
      ))}
    </div>
  )
}
