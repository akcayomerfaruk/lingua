import type { TFunction } from 'i18next'
import { ApiError } from '../api/client'

const KEYS: Record<string, string> = {
  reading_length_unmet: 'reading.lengthFailed',
  reading_too_short: 'reading.tooShort',
}

export function readingErrorText(t: TFunction, error: unknown): string {
  const code = (error instanceof ApiError && error.code) || ''
  return t(KEYS[code] ?? `studio.errors.${code}`, { defaultValue: t('studio.error') })
}
