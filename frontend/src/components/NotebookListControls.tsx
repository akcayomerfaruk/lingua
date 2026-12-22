import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'
import { MenuOption, NotebookMenu } from './NotebookMenu'
import { NotebookPageHeading } from './NotebookPageHeading'
import { QuickAddButton } from './QuickAddPanel'


export function NotebookHeading({ title, description, labelScope, onAdd, addLabel }: {
  title: string; description: string; labelScope: 'word' | 'topic'; onAdd: () => void; addLabel: string
}) {
  const { t } = useTranslation()
  const location = useLocation()
  return <NotebookPageHeading title={title} description={description}>
    <div className="notebook-heading-actions">
      <Link className="btn-secondary spread-action notebook-labels-link" state={{returnTo: location.pathname + location.search}} to={labelScope === 'topic' ? '../labels?scope=topic' : '../labels'}><NavigationIcon name="label"/><span className="notebook-labels-text">{t('nav.labels')}</span></Link>
      <QuickAddButton label={addLabel} onClick={onAdd}/>
    </div>
  </NotebookPageHeading>
}

export function NotebookListEmpty({ icon, message, add }: {
  icon: 'words' | 'topics' | 'find-text'; message: string; add?: { label: string; onClick: () => void }
}) {
  return <div className="notebook-list-empty">
    <span className="notebook-list-empty-icon"><NavigationIcon name={icon}/></span>
    <p>{message}</p>
    {add && <QuickAddButton label={add.label} onClick={add.onClick}/>}
  </div>
}

export function FilterChip({ active, color, onClick, children }: { active: boolean; color?: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick} style={active && color ? { backgroundColor: `color-mix(in srgb, ${color} 12%, #fffefa)`, borderColor: color, color: '#29332f' } : undefined} className="notebook-filter-chip">{children}</button>
}

/** Status choices and menus, then a line that is always there for the count and the extra filters, so choosing one never moves the list. */
export function ListStatusBar({ statuses, count, filters, onClear, children }: { statuses: ReactNode; count: ReactNode; filters?: ReactNode; onClear?: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  return <div className="notebook-status-toolbar">
    <div className="notebook-status-chips">{statuses}</div>
    <div className="notebook-list-tools">{children}</div>
    <div className="notebook-list-summary">
      <span className="notebook-list-count">{count}</span>
      {onClear && <button type="button" className="notebook-clear-filters" onClick={onClear} aria-label={t('usability.clearFilters')} title={t('usability.clearFilters')}><span aria-hidden="true">×</span><span className="notebook-clear-label">{t('usability.clearFilters')}</span></button>}
      {filters}
    </div>
  </div>
}

export function ActiveFilterChip({ onClear, children }: { onClear: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClear} className="group shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700">{children} <span className="ml-1 text-slate-300 group-hover:text-sage-700 group-focus-visible:text-sage-700">×</span></button>
}

export function TransferIcon({ importing = false }: { importing?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true"><path className="export-icon-arrow" d={importing ? 'M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5' : 'M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5'} strokeLinecap="round" strokeLinejoin="round"/><path className="export-icon-tray" d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" strokeLinecap="round" strokeLinejoin="round"/></svg>
}

export function TransferMenu({ exporting, canExport, onExport, onImport }: {
  exporting: boolean; canExport: boolean; onExport: () => void; onImport: () => void
}) {
  const { t } = useTranslation()
  return <NotebookMenu className="library-transfer" triggerClass="btn-ghost spread-action" busy={exporting}
    trigger={<><TransferIcon/>{exporting ? t('words.exporting') : t('library.transfer')}</>}>
    {close => <>
      <MenuOption icon={<TransferIcon/>} disabled={!canExport || exporting} onSelect={() => { close(); onExport() }}>{t('words.export')}</MenuOption>
      <MenuOption icon={<TransferIcon importing/>} disabled={exporting} onSelect={() => { close(); onImport() }}>{t('words.import')}</MenuOption>
    </>}
  </NotebookMenu>
}

export function FilterMenu({ activeCount, children }: { activeCount: number; children: ReactNode }) {
  const { t } = useTranslation()
  return <NotebookMenu panelClass="menu-filters" panelLabel={t('words.filters')}
    trigger={<>{t('words.filters')}{activeCount > 0 && <span className="menu-count">{activeCount}</span>}</>}>{children}</NotebookMenu>
}

export function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return <section><h3>{title}</h3><div>{children}</div></section>
}

export function SortMenu<T extends string>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (value: T) => void }) {
  const { t } = useTranslation()
  const selected = t(`words.sortOptions.${value}`)
  return <NotebookMenu className="library-sort" trigger={<><span className="menu-value sort-value">{selected}</span><span className="menu-value sort-label" aria-hidden="true">{t('words.sort')}</span></>} label={`${t('words.sort')}: ${selected}`} panelLabel={t('words.sort')}>
    {close => options.map(option => <MenuOption key={option} selected={option === value}
      onSelect={() => { close(); onChange(option) }}>{t(`words.sortOptions.${option}`)}</MenuOption>)}
  </NotebookMenu>
}
