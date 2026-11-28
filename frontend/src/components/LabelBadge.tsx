import { useTranslation } from 'react-i18next'
import type { Label } from '../types'
import { labelColor } from './labelColors'


export function LabelBadge({ label, onRemove }: { label: Label; onRemove?: () => void }) {
  const { t } = useTranslation()
  const color = labelColor(label.color)
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-slate-700"
      style={{ backgroundColor: `color-mix(in srgb, ${color} 12%, #fffefa)`, border: `1px solid color-mix(in srgb, ${color} 45%, #dedfd7)` }}
    >
      {label.name}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="cursor-pointer leading-none text-slate-500 hover:text-slate-800"
          aria-label={`${t('common.remove')}: ${label.name}`}
        >
          ×
        </button>
      )}
    </span>
  )
}
