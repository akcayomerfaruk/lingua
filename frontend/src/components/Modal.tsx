import { useEffect, useRef, useId } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'


export function Modal({
  title,
  onClose,
  children,
  maxWidth = 'max-w-md',
  className = '',
  cards = false,
}: {
  title?: string
  onClose: () => void
  children: React.ReactNode
  maxWidth?: string
  className?: string
  cards?: boolean
}) {
  const { t } = useTranslation()
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    const root = document.getElementById('root')
    const previousInert = root?.inert ?? false
    if (cards && root) root.inert = true
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== panel.current) return
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current() }
      if (e.key === 'Tab') {
        const elements = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]') ?? []).filter(el => el.getClientRects().length > 0)
        const first = elements[0], last = elements[elements.length - 1]
        if (!first) { e.preventDefault(); panel.current?.focus() }
        else if (e.shiftKey && (document.activeElement === first || !elements.includes(document.activeElement as HTMLElement))) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && (document.activeElement === last || !elements.includes(document.activeElement as HTMLElement))) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      if (cards && root) root.inert = previousInert
      if (previous?.isConnected) previous.focus()
    }
  }, [cards])

  return createPortal(
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-6 ${cards ? 'today-deck-overlay' : ''}`}>
      <div className={`animate-overlay absolute inset-0 bg-slate-900/40 ${cards ? 'backdrop-blur-md' : 'backdrop-blur-sm'}`} onClick={cards ? undefined : onClose} />
      <div
        role="dialog"
        ref={panel}
        tabIndex={-1}
        aria-labelledby={title ? titleId : undefined}
        aria-modal="true"
        className={`animate-panel relative z-10 flex max-h-full w-full flex-col ${maxWidth} ${cards ? 'today-open-deck' : 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10'} ${className}`}
      >
        {title && (
          <div className={cards ? 'today-deck-header' : 'flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-6 py-4'}>
            <h2 id={titleId} className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
            <button onClick={onClose} className={cards ? 'today-deck-control today-deck-back-button' : 'btn-icon -mr-1.5'} aria-label={cards ? t('todayAgenda.back') : t('common.close')}>
              {cards ? `← ${t('todayAgenda.back')}` : '✕'}
            </button>
          </div>
        )}
        <div className={cards ? 'today-deck-content' : 'overflow-y-auto p-6'}>{children}</div>
      </div>
    </div>,
    document.body,
  )
}
