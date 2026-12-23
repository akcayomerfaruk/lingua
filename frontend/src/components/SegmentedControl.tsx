import type { ReactNode } from 'react'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'

/** A small choice within a page. The highlight slides to the chosen option. */
export function SegmentedControl<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string
  value: T
  options: { value: T; label: ReactNode; controls?: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  const row = useSlidingIndicator<HTMLDivElement>(value)
  return (
    <div ref={row} className={`segmented ${className}`} role="group" aria-label={label}>
      <span className="segmented-indicator" aria-hidden="true" />
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          aria-controls={option.controls}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
