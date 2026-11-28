import { useEffect, useRef, useId } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'


export function Modal({
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-md',
  className = '',
  cards = false,
  footer,
  busy = false,
  inertBackground = false,
  exiting = false,
  onExited,
}: {
  title?: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  maxWidth?: string
  className?: string
  cards?: boolean
  footer?: React.ReactNode
  busy?: boolean
  inertBackground?: boolean
  exiting?: boolean
  onExited?: () => void
}) {
  const { t } = useTranslation()
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  const pending = useRef(busy)
  useEffect(() => { close.current = onClose; pending.current = busy }, [onClose, busy])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    const root = document.getElementById('root')
    const previousInert = root?.inert ?? false
    if ((cards || inertBackground) && root) root.inert = true
    const initialFocus = cards ? panel.current?.querySelector<HTMLElement>('.today-deck-title') : panel.current
    if (!panel.current?.contains(document.activeElement)) initialFocus?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== panel.current) return
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); if (!pending.current) close.current() }
      if (e.key === 'Tab') {
        const elements = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]') ?? []).filter(el => el.getClientRects().length > 0)
        const first = elements[0], last = elements[elements.length - 1]
        if (!first) { e.preventDefault(); panel.current?.focus() }
        else if (e.shiftKey && (document.activeElement === first || document.activeElement === initialFocus || document.activeElement === panel.current || !panel.current?.contains(document.activeElement))) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && (document.activeElement === last || document.activeElement === initialFocus || document.activeElement === panel.current || !panel.current?.contains(document.activeElement))) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      if ((cards || inertBackground) && root) root.inert = previousInert
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [cards, inertBackground])

  return createPortal(
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-6 ${cards ? `today-deck-overlay ${exiting ? 'is-closing' : ''}` : ''}`}>
      <div className={cards ? 'today-deck-veil absolute inset-0' : 'animate-overlay absolute inset-0 bg-slate-900/40 backdrop-blur-sm'} onClick={cards || busy ? undefined : onClose} />
      <div
        role="dialog"
        ref={panel}
        tabIndex={-1}
        aria-labelledby={title ? titleId : undefined}
        aria-modal="true"
        aria-busy={busy || exiting || undefined}
        onAnimationEnd={cards && exiting ? event => {if (event.target === event.currentTarget && event.animationName === 'today-surface-out') onExited?.()} : undefined}
        className={`relative z-10 flex max-h-full w-full flex-col ${maxWidth} ${cards ? 'today-open-deck' : 'animate-panel overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10'} ${className}`}
      >
        {title && (
          <div className={cards ? 'today-deck-header' : 'flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-6 py-4'}>
            <div><h2 id={titleId} tabIndex={cards ? -1 : undefined} className={`text-lg font-semibold tracking-tight text-slate-900 ${cards ? 'today-deck-title' : ''}`}>{title}</h2>{subtitle && <p className="today-deck-subtitle">{subtitle}</p>}</div>
            <button type="button" onClick={onClose} disabled={busy || exiting} className={cards ? 'today-deck-control today-deck-back-button' : 'btn-icon -mr-1.5'} aria-label={cards ? t('todayAgenda.back') : t('common.close')}>
              {cards ? <><NavigationIcon name="back"/><span>{t('todayAgenda.back')}</span></> : '✕'}
            </button>
          </div>
        )}
        <div className={cards ? 'today-deck-content' : 'modal-body min-h-0 overflow-y-auto p-6'}>{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}
