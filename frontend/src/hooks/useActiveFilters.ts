import { useTranslation } from 'react-i18next'
import type { ActiveFilter } from '../components/NotebookListControls'
import type { Label } from '../types'
import type { EntryListQuery } from './useEntryListQuery'

/** The chosen filters of a word or topic list, in the order of the menu. */
export function useActiveFilters(
  list: EntryListQuery,
  labels: Label[] | undefined,
): ActiveFilter[] {
  const { t } = useTranslation()
  return [
    ...list.statuses.map((status) => ({
      key: status,
      field: t('words.sortOptions.status'),
      value: t(`learning.${status}`),
      clear: () => list.toggle('status', status),
    })),
    ...list.levels.map((level) => ({
      key: level,
      field: t('words.fields.level'),
      value: level,
      clear: () => list.toggle('level', level),
    })),
    ...list.parts.map((part) => ({
      key: part,
      field: t('words.fields.part_of_speech'),
      value: t(`words.partsOfSpeech.${part}`, { defaultValue: part }),
      clear: () => list.toggle('pos', part),
    })),
    // The labels keep their own order; one that is gone is shown by its number, to be taken off.
    ...[
      ...(labels ?? []).filter((label) => list.labelIds.includes(label.id)),
      ...list.labelIds
        .filter((id) => !labels?.some((label) => label.id === id))
        .map((id) => ({ id, name: String(id) })),
    ].map(({ id, name }) => ({
      key: `label-${id}`,
      field: t('nav.labels'),
      value: name,
      clear: () => list.toggle('label', id),
    })),
  ]
}
