import { useEffect, useRef, useState } from 'react'


export function PageSizeSelect<T extends number>({ value, sizes, onChange, label }: {
  value: T
  sizes: readonly T[]
  onChange: (size: T) => void
  label: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function close(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  return <div ref={ref} className="relative">
    <button type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open}
      onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}
      className={`flex min-w-20 cursor-pointer items-center justify-between gap-3 rounded-xl border bg-white/90 px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition ${open ? 'border-sage-300 ring-4 ring-sage-500/10' : 'border-slate-200 hover:border-sage-200 hover:bg-white'}`}>
      <span className="tabular-nums">{value}</span>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && <div role="listbox" aria-label={label} className="absolute bottom-full left-0 z-40 mb-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
      {sizes.map(size => <button key={size} type="button" role="option" aria-selected={size === value}
        onClick={() => { onChange(size); setOpen(false) }}
        className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm tabular-nums transition ${size === value ? 'bg-sage-50 font-semibold text-sage-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
        {size}{size === value && <span className="text-xs text-sage-500">✓</span>}
      </button>)}
    </div>}
  </div>
}
