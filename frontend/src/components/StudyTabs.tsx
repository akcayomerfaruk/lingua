import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import type { StudyMode } from '../lib/studyMode'
import { NavigationIcon } from './NavigationIcon'

/** Tabs at the top of the right page; a line marks the chosen one. */
export function StudyTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  controls,
}: {
  label: string
  value: T | null
  options: {
    value: T
    label: string
    icon?: ComponentProps<typeof NavigationIcon>['name']
  }[]
  onChange: (value: T) => void
  disabled?: boolean
  controls?: string
}) {
  const row = useSlidingIndicator<HTMLDivElement>(value)
  return (
    <div ref={row} className="study-tabs" role="group" aria-label={label}>
      <span className="study-tabs-indicator" aria-hidden="true" />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          aria-controls={controls}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.icon && <NavigationIcon name={option.icon} />}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  )
}

export function StudyModeTabs({
  mode,
  onChange,
  disabled,
}: {
  mode: StudyMode | null
  onChange: (mode: StudyMode) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <StudyTabs
      label={`${t('todayAgenda.repeat')} / ${t('todayAgenda.learn')}`}
      value={mode}
      onChange={onChange}
      disabled={disabled}
      options={[
        { value: 'review', label: t('todayAgenda.repeat'), icon: 'repeat' },
        { value: 'learn', label: t('todayAgenda.learn'), icon: 'reading' },
      ]}
    />
  )
}

export function TextSourceTabs({
  value,
  onChange,
  disabled,
  controls,
}: {
  value: 'generate' | 'own'
  onChange: (value: 'generate' | 'own') => void
  disabled?: boolean
  controls: string
}) {
  const { t } = useTranslation()
  return (
    <StudyTabs
      label={t('studio.inputChoice')}
      value={value}
      onChange={onChange}
      disabled={disabled}
      controls={controls}
      options={[
        { value: 'generate', label: t('studio.input.generate'), icon: 'prepare' },
        { value: 'own', label: t('studio.input.own'), icon: 'own-text' },
      ]}
    />
  )
}
