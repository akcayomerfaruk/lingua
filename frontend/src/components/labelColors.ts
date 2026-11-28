const LABEL_COLORS = {
  red: '#ef4444',
  orange: '#f97316',
  yellow: '#eab308',
  green: '#22c55e',
  turquoise: '#06b6d4',
  blue: '#3b82f6',
  purple: '#8b5cf6',
  pink: '#ec4899',
  gray: '#64748b',
}

export const LABEL_COLOR_OPTIONS = Object.entries(LABEL_COLORS)
export const LABEL_PALETTE = Object.values(LABEL_COLORS)

export const DEFAULT_LABEL_COLOR = '#64748b'

export function labelColor(color: string | null | undefined): string {
  return color ?? DEFAULT_LABEL_COLOR
}
