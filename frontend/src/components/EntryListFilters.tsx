import { useTranslation } from 'react-i18next'
import type { EntryListQuery } from '../hooks/useEntryListQuery'
import { ENTRY_SORTS, LEVELS, PARTS_OF_SPEECH } from '../lib/entryOptions'
import type { Label } from '../types'
import { labelColor } from './labelColors'
import { FilterChip, FilterMenu, FilterSection } from './NotebookListControls'

export function EntryListFilters({
  list,
  labels,
  activeCount,
  parts = false,
}: {
  list: EntryListQuery
  labels: Label[]
  activeCount: number
  /** Only words have a part of speech. */
  parts?: boolean
}) {
  const { t } = useTranslation()
  return (
    <FilterMenu
      activeCount={activeCount}
      statuses={list.statuses}
      onStatus={(status) => list.toggle('status', status)}
      sort={list.sort}
      sortOptions={ENTRY_SORTS}
      onSort={list.setSort}
      pageSize={list.pageSize}
      onPageSize={list.changePageSize}
    >
      <FilterSection title={t('words.fields.level')}>
        <FilterChip active={!list.levels.length} onClick={() => list.toggle('level', null)}>
          {t('learning.all')}
        </FilterChip>
        {LEVELS.map((level) => (
          <FilterChip
            key={level}
            active={list.levels.includes(level)}
            onClick={() => list.toggle('level', level)}
          >
            {level}
          </FilterChip>
        ))}
      </FilterSection>
      {parts && (
        <FilterSection title={t('words.fields.part_of_speech')}>
          <FilterChip active={!list.parts.length} onClick={() => list.toggle('pos', null)}>
            {t('learning.all')}
          </FilterChip>
          {PARTS_OF_SPEECH.map((part) => (
            <FilterChip
              key={part}
              active={list.parts.includes(part)}
              onClick={() => list.toggle('pos', part)}
            >
              {t(`words.partsOfSpeech.${part}`)}
            </FilterChip>
          ))}
        </FilterSection>
      )}
      <FilterSection title={t('labels.filterByLabel')}>
        <FilterChip active={!list.labelIds.length} onClick={() => list.toggle('label', null)}>
          {t('labels.all')}
        </FilterChip>
        {labels.map((label) => (
          <FilterChip
            key={label.id}
            active={list.labelIds.includes(label.id)}
            color={labelColor(label.color)}
            onClick={() => list.toggle('label', label.id)}
          >
            {label.name}
          </FilterChip>
        ))}
      </FilterSection>
    </FilterMenu>
  )
}
