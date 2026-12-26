import { useId, type ComponentProps } from 'react'
import { NavigationIcon } from './NavigationIcon'

export interface Choice<T extends string> {
  value: T
  title: string
  hint?: string
  icon?: ComponentProps<typeof NavigationIcon>['name']
}

/** The possible answers to one question; the dialog's main button carries the chosen one out. */
export function ChoiceCards<T extends string>({
  label,
  value,
  choices,
  onChange,
  disabled = false,
}: {
  label: string
  value: T | null
  choices: Choice<T>[]
  onChange: (value: T) => void
  disabled?: boolean
}) {
  const name = useId()
  return (
    <div className="choice-cards" role="radiogroup" aria-label={label}>
      {choices.map((choice) => (
        <label key={choice.value} className="choice-card">
          <input
            type="radio"
            name={name}
            aria-label={choice.title}
            aria-describedby={choice.hint ? `${name}-${choice.value}` : undefined}
            checked={value === choice.value}
            disabled={disabled}
            onChange={() => onChange(choice.value)}
          />
          {choice.icon && (
            <span className="choice-card-icon">
              <NavigationIcon name={choice.icon} />
            </span>
          )}
          <strong>{choice.title}</strong>
          {choice.hint && <span id={`${name}-${choice.value}`}>{choice.hint}</span>}
        </label>
      ))}
    </div>
  )
}
