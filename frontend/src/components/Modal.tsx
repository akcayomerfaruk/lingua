import { useContext, useEffect, useRef, useId } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { StudyModeContext } from '../hooks/useStudyMode'
import { lockPageScroll } from '../lib/pageScrollLock'
import { NavigationIcon } from './NavigationIcon'
import { handleDialogKey } from '../lib/dialogKeys'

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
    if (!panel.current?.contains(document.activeElement))
      panel.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) =>
      handleDialogKey(event, panel.current, () => {
        if (!pending.current) close.current()
      })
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
        className={`relative z-10 flex max-h-full w-full flex-col ${maxWidth} animate-panel modal-panel ${className}`}
      >
        {title && (
          <div className="modal-header">
            <div>
              <h2 id={titleId}>{title}</h2>
              {subtitle && <p>{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="btn-icon -mr-1.5"
              aria-label={t('common.close')}
            >
              <NavigationIcon name="close" />
            </button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}
