import { useContext, useEffect, useRef, useId } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { StudyModeContext } from '../hooks/useStudyMode'
import { lockPageScroll } from '../lib/pageScrollLock'

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-md',
  className = '',
  footer,
  busy = false,
  inertBackground = false,
}: {
  title?: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  maxWidth?: string
  className?: string
  footer?: React.ReactNode
  busy?: boolean
  inertBackground?: boolean
}) {
  const { t } = useTranslation()
  const studyMode = useContext(StudyModeContext)
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  const pending = useRef(busy)
  useEffect(() => {
    close.current = onClose
    pending.current = busy
  }, [onClose, busy])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')
    const previousInert = root?.inert ?? false
    if (inertBackground && root) root.inert = true
    const initialFocus = panel.current
    if (!panel.current?.contains(document.activeElement))
      initialFocus?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== panel.current) return
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        e.stopPropagation()
        if (!pending.current) close.current()
      }
      if (e.key === 'Tab') {
        const elements = Array.from(
          panel.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]',
          ) ?? [],
        ).filter((el) => el.getClientRects().length > 0)
        const first = elements[0],
          last = elements[elements.length - 1]
        if (!first) {
          e.preventDefault()
          panel.current?.focus()
        } else if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === initialFocus ||
            document.activeElement === panel.current ||
            !panel.current?.contains(document.activeElement))
        ) {
          e.preventDefault()
          last.focus()
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === initialFocus ||
            document.activeElement === panel.current ||
            !panel.current?.contains(document.activeElement))
        ) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    const unlockScroll = lockPageScroll()
    return () => {
      window.removeEventListener('keydown', onKey)
      unlockScroll()
      if (inertBackground && root) root.inert = previousInert
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [inertBackground])

  return createPortal(
    <div className="modal-layer fixed inset-0 z-50 flex items-center justify-center p-6">
      <div
        className="modal-backdrop animate-overlay absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={busy ? undefined : onClose}
      />
      <div
        role="dialog"
        data-study-mode={studyMode}
        ref={panel}
        tabIndex={-1}
        aria-labelledby={title ? titleId : undefined}
        aria-modal="true"
        aria-busy={busy || undefined}
        className={`relative z-10 flex max-h-full w-full flex-col ${maxWidth} animate-panel overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 ${className}`}
      >
        {title && (
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 id={titleId} className="text-lg font-semibold tracking-tight text-slate-900">
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="btn-icon -mr-1.5"
              aria-label={t('common.close')}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        )}
        <div className="modal-body min-h-0 overflow-y-auto p-6">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}
