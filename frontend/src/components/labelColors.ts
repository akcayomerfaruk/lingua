const LABEL_COLORS = {
  red: '#b5675a',
  orange: '#c58a5e',
  yellow: '#c2a45c',
  green: '#6f9673',
  turquoise: '#5f9a98',
  blue: '#6488a6',
  purple: '#8779a5',
  pink: '#b97c93',
  gray: '#77827b',
}

export const LABEL_COLOR_OPTIONS = Object.entries(LABEL_COLORS)
export const LABEL_PALETTE = Object.values(LABEL_COLORS)

export const DEFAULT_LABEL_COLOR = LABEL_COLORS.gray

export function labelColor(color: string | null | undefined): string {
  return color ?? DEFAULT_LABEL_COLOR
}
