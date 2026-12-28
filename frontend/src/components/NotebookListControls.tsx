import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'
import { MenuOption, NotebookMenu } from './NotebookMenu'
import { NotebookPageHeading } from './NotebookPageHeading'
import { MessageCopy } from './NotebookMessage'
import { QuickAddButton } from './QuickAddPanel'
import { LIST_PAGE_SIZES, type ListPageSize } from '../lib/pageSizes'
import type { LearningStatus } from '../types'

const LEARNING_STATUSES: readonly LearningStatus[] = ['new', 'learning', 'reviewing', 'learned']

export function NotebookHeading({
  title,
  count,
  onAdd,
  addLabel,
}: {
  title: string
  count: string | null
  onAdd: () => void
  addLabel: string
}) {
  const { t } = useTranslation()
  return (
    <NotebookPageHeading title={title} count={count}>
      <div className="notebook-heading-actions">
        <QuickAddButton label={addLabel} phoneLabel={t('common.add')} onClick={onAdd} />
      </div>
    </NotebookPageHeading>
  )
}

/** What is used now and then, at the end of the search row. */
export function ListMoreMenu({
  labelScope,
  exporting,
  canExport,
  onExport,
  onImport,
}: {
  labelScope: 'word' | 'topic'
  exporting: boolean
  canExport: boolean
  onExport: () => void
  onImport: () => void
}) {
  const { t } = useTranslation()
  const location = useLocation()
  return (
    <NotebookMenu
      className="notebook-more"
      triggerClass="btn-ghost"
      label={t('library.actions')}
      busy={exporting}
      chevron={null}
      trigger={
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="19" cy="12" r="1.6" />
        </svg>
      }
    >
      {(close) => (
        <>
          <Link
            className="menu-option"
            state={{ returnTo: location.pathname + location.search }}
            to={labelScope === 'topic' ? '../labels?scope=topic' : '../labels'}
          >
            <NavigationIcon name="label" />
            <span>{t('nav.labels')}</span>
          </Link>
          <section className="menu-group">
            <h3>{t('library.file')}</h3>
            <MenuOption
              icon={<TransferIcon />}
              disabled={!canExport || exporting}
              onSelect={() => {
                close()
                onExport()
              }}
            >
              {t(exporting ? 'words.exporting' : 'words.export')}
            </MenuOption>
            <MenuOption
              icon={<TransferIcon importing />}
              disabled={exporting}
              onSelect={() => {
                close()
                onImport()
              }}
            >
              {t('words.import')}
            </MenuOption>
          </section>
        </>
      )}
    </NotebookMenu>
  )
}

/** On the right page, beside the drawing that stands in the list's place. */
export function NotebookListEmpty({
  message,
  add,
  onClear,
}: {
  message: string
  add?: { label: string; onClick: () => void }
  onClear?: () => void
}) {
  const { t } = useTranslation()
  return (
    <MessageCopy title={message}>
      {add && <QuickAddButton label={add.label} onClick={add.onClick} />}
      {onClear && (
        <button type="button" className="btn-secondary" onClick={onClear}>
          {t('usability.clearFilters')}
        </button>
      )}
    </MessageCopy>
  )
}

export function FilterChip({
  active,
  color,
  onClick,
  children,
}: {
  active: boolean
  color?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={
        active && color
          ? {
              backgroundColor: `color-mix(in srgb, ${color} 12%, #fffefa)`,
              borderColor: color,
              color: '#29332f',
            }
          : undefined
      }
      className="notebook-filter-chip"
    >
      {children}
    </button>
  )
}

export interface ActiveFilter {
  key: string
  field: string
  value: string
  clear: () => void
}

/** The chosen filters under the search field, one tap from being removed. */
export function ActiveFilters({
  filters,
  onClear,
}: {
  filters: ActiveFilter[]
  onClear: () => void
}) {
  const { t } = useTranslation()
  if (!filters.length) return null
  return (
    <div className="notebook-active-filters" role="group" aria-label={t('words.filters')}>
      {filters.map((filter) => (
        <button
          key={filter.key}
          type="button"
          className="notebook-active-filter"
          onClick={filter.clear}
          aria-label={`${t('usability.clearFilters')}: ${filter.field}, ${filter.value}`}
        >
          {filter.value}
          <span aria-hidden="true">×</span>
        </button>
      ))}
      {filters.length > 1 && (
        <button type="button" className="notebook-clear-filters" onClick={onClear}>
          {t('usability.clearFilters')}
        </button>
      )}
    </div>
  )
}

export function TransferIcon({ importing = false }: { importing?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        d={importing ? 'M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5' : 'M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Status, order, the page's own filters and how many are shown at once, all in one menu. */
export function FilterMenu<T extends string>({
  activeCount,
  statuses,
  onStatus,
  sort,
  sortOptions,
  onSort,
  pageSize,
  onPageSize,
  children,
}: {
  activeCount: number
  statuses: readonly LearningStatus[]
  onStatus: (status: LearningStatus | null) => void
  sort: T
  sortOptions: readonly T[]
  onSort: (value: T) => void
  pageSize: ListPageSize
  onPageSize: (size: ListPageSize) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <NotebookMenu
      className="notebook-filter-menu"
      panelClass="menu-filters"
      panelLabel={t('words.filters')}
      trigger={
        <>
          <NavigationIcon name="filter" />
          <span className="notebook-filter-label">{t('words.filters')}</span>
          {activeCount > 0 && <span className="menu-count">{activeCount}</span>}
        </>
      }
    >
      <FilterSection title={t('words.sortOptions.status')}>
        <FilterChip active={statuses.length === 0} onClick={() => onStatus(null)}>
          {t('learning.all')}
        </FilterChip>
        {LEARNING_STATUSES.map((status) => (
          <FilterChip
            key={status}
            active={statuses.includes(status)}
            onClick={() => onStatus(status)}
          >
            {t(`learning.${status}`)}
          </FilterChip>
        ))}
      </FilterSection>
      <FilterSection title={t('words.sort')}>
        {sortOptions.map((option) => (
          <FilterChip key={option} active={option === sort} onClick={() => onSort(option)}>
            {t(`words.sortOptions.${option}`)}
          </FilterChip>
        ))}
      </FilterSection>
      {children}
      <FilterSection title={t('words.perPage')}>
        {LIST_PAGE_SIZES.map((size) => (
          <FilterChip key={size} active={size === pageSize} onClick={() => onPageSize(size)}>
            {size}
          </FilterChip>
        ))}
      </FilterSection>
    </NotebookMenu>
  )
}

export function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      <div>{children}</div>
    </section>
  )
}
