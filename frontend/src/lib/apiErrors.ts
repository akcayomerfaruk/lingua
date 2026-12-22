import type { TFunction } from 'i18next'
import { ApiError } from '../api/client'

// Backend'in sabit (Ingilizce) hata mesajlarini bilinen UI dillerine cevirir.
// Yeni bir hata eklenirse hem burada hem i18n dosyalarinda errors.* altina
// karsiligi eklenmeli; eslesmeyen mesajlar oldugu gibi (Ingilizce) gosterilir.
const KNOWN_PATTERNS: { test: RegExp; key: string }[] = [
  { test: /^Unknown word type$/, key: 'errors.importUnknownWordType' },
  { test: /^Word not found$/, key: 'errors.importReplaceWordNotFound' },
  { test: /^This record was changed elsewhere/, key: 'errors.importWordChanged' },
  { test: /^A lesson is half finished/, key: 'errors.importLessonInProgress' },
]

const CODE_KEYS: Record<string, string> = {
  notebook_exists: 'errors.duplicateCourse',
  notebook_deletion_pending: 'errors.notebookDeletionPending',
}

export function translateApiError(t: TFunction, error: unknown): string {
  if (error instanceof ApiError && error.code && CODE_KEYS[error.code]) {
    return t(CODE_KEYS[error.code])
  }
  const message = error instanceof Error ? error.message : String(error)
  const match = KNOWN_PATTERNS.find((p) => p.test.test(message))
  return match ? t(match.key) : message
}
