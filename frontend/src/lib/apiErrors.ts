import type { TFunction } from 'i18next'

const KEYS: Record<string, string> = {
  notebook_exists: 'errors.duplicateCourse',
  notebook_deletion_pending: 'errors.notebookDeletionPending',
  unknown_word_type: 'errors.importUnknownWordType',
  word_not_found: 'errors.importReplaceWordNotFound',
  entry_changed: 'errors.importWordChanged',
  study_progress_choice: 'errors.importLessonInProgress',
}

/** What an error with a code means in the user's language; nothing if there is no text for it. */
export function errorText(t: TFunction, error: unknown): string | undefined {
  const key = KEYS[(error as { code?: string } | null)?.code ?? '']
  return key && t(key)
}
