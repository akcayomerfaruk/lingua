import { useTranslation } from 'react-i18next'
import { LABEL_COLOR_OPTIONS } from './labelColors'

const ARC_RADIUS = 80

export function LabelColorPalette({
  value,
  onChange,
  layout = 'row',
  disabled = false,
}: {
  value: string
  onChange: (color: string) => void
  layout?: 'row' | 'arc'
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const arc = layout === 'arc'
  return (
    <div
      className={arc ? 'entry-label-color-arc' : 'flex flex-wrap gap-1.5'}
      role="group"
      aria-label={t('labels.color')}
    >
      {LABEL_COLOR_OPTIONS.map(([name, color], index) => {
        const angle = (index * Math.PI) / (LABEL_COLOR_OPTIONS.length - 1)
        const x = -Math.cos(angle) * ARC_RADIUS
        const y = Math.sin(angle) * ARC_RADIUS
        const position = arc
          ? {
              left: `calc(50% + ${x}px)`,
              bottom: `calc(var(--label-arc-base) + ${y}px)`,
              '--label-swatch-start-x': `${-x}px`,
              '--label-swatch-start-y': `${y}px`,
            }
          : undefined
        return (
          <button
            key={color}
            type="button"
            disabled={disabled}
            onClick={() => onChange(color)}
            style={arc ? position : { backgroundColor: color }}
            className={
              arc
                ? 'entry-label-color-swatch'
                : `label-color-dot h-8 w-8 rounded-full transition motion-reduce:transition-none ${value === color ? 'ring-2 ring-slate-800 ring-offset-1' : 'hover:scale-110'}`
            }
            aria-label={t(`labels.colors.${name}`)}
            aria-pressed={value === color}
          >
            {arc && <span aria-hidden="true" style={{ backgroundColor: color }} />}
          </button>
        )
      })}
    </div>
  )
}
