import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'


export function NotebookHeading({ eyebrow, title, description, labelScope, onAdd, addLabel }: {
  eyebrow: string; title: string; description: string; labelScope: 'word' | 'topic'; onAdd: () => void; addLabel: string
}) {
  const { t } = useTranslation()
  return <header className="notebook-heading">
    <div><p className="notebook-eyebrow">{eyebrow}</p><h1>{title}</h1><p className="notebook-description">{description}</p></div>
    <div className="notebook-heading-actions"><Link className="btn-ghost" to={labelScope === 'topic' ? '../labels?scope=topic' : '../labels'}>{t('nav.labels')}</Link><button type="button" className="btn-primary notebook-add-button" onClick={onAdd}>+ {addLabel}</button></div>
  </header>
}

export function FilterChip({ active, color, onClick, children }: { active: boolean; color?: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick} style={active && color ? { backgroundColor: color, borderColor: color, color: '#fff' } : undefined} className={`cursor-pointer rounded border border-transparent px-3 py-1.5 text-xs font-medium transition ${active ? 'bg-sage-100 text-sage-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}>{children}</button>
}

export function ActiveFilterChip({ onClear, children }: { onClear: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClear} className="group cursor-pointer rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700">{children} <span className="ml-1 text-slate-300 group-hover:text-sage-700 group-focus-visible:text-sage-700">×</span></button>
}

export function TransferIcon({ importing = false }: { importing?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true"><path className="export-icon-arrow" d={importing ? 'M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5' : 'M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5'} strokeLinecap="round" strokeLinejoin="round"/><path className="export-icon-tray" d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" strokeLinecap="round" strokeLinejoin="round"/></svg>
}
