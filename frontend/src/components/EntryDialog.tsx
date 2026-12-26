import { useBlocker } from 'react-router-dom'
import { DraftContext } from '../hooks/useDraftGuard'
import { StudyModeContext } from '../hooks/useStudyMode'
import { useConfirm, type ConfirmOptions } from '../hooks/useConfirm'
import { lockPageScroll } from '../lib/pageScrollLock'
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

export function EntryDialog({
  title,
  subtitle,
  eyebrow,
  children,
  footer,
  navigation,
  entryKey,
  compact = false,
  busy = false,
  onClose,
  draftConfirmation,
  quickAdd = false,
  form = quickAdd,
  entryTitle = false,
}: {
  title: string
  subtitle?: string
  eyebrow?: string
  children: ReactNode
  footer?: ReactNode
  navigation?: ReactNode
  entryKey?: number
  compact?: boolean
  busy?: boolean
  onClose: () => void
  draftConfirmation?: ConfirmOptions
  quickAdd?: boolean
  /** A window in the middle for adding and editing; reading keeps the panel at the side. */
  form?: boolean
  /** The content shows the name itself, so the header only announces it. */
  entryTitle?: boolean
}) {
  const { t } = useTranslation()
  const studyMode = useContext(StudyModeContext)
  const [dirty, setDirty] = useState(false)
  const confirm = useConfirm()
  const asking = useRef(false)
  const leave = useCallback(
    async (action: () => void, closing = false) => {
      if (busy || asking.current) return
      asking.current = true
      const form = closing ? panel.current?.querySelector('form') : null
      try {
        if (
          !dirty ||
          (await confirm({
            ...(draftConfirmation ?? { kind: 'leave', message: t('reliability.unsaved') }),
            onSave: form ? () => form.requestSubmit() : undefined,
          }))
        )
          action()
      } finally {
        asking.current = false
      }
    },
    [busy, dirty, confirm, t, draftConfirmation],
  )
  const blocker = useBlocker(dirty)
  useEffect(() => {
    if (blocker.state === 'blocked') {
      let proceeding = false
      void leave(() => {
        proceeding = true
        blocker.proceed()
      }).then(() => {
        if (!proceeding && blocker.state === 'blocked') blocker.reset()
      })
    }
  }, [blocker, leave])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const titleId = useId()
  const layer = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  const pending = useRef(busy)
  useLayoutEffect(() => {
    close.current = () => {
      void leave(onClose, true)
    }
    pending.current = busy
  }, [onClose, busy, leave])
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const body = document.body
    const viewport = document.documentElement
    const padding = body.style.paddingInlineEnd
    const scrollbarGutter = viewport.style.scrollbarGutter
    const gutterWidth =
      getComputedStyle(viewport).scrollbarGutter === 'stable'
        ? window.innerWidth - (layer.current?.clientWidth ?? window.innerWidth)
        : 0
    const root = document.getElementById('root')
    const previousInert = root?.inert ?? false
    const previousAriaHidden = root?.getAttribute('aria-hidden') ?? null
    if (root) root.inert = true
    if (!panel.current?.contains(document.activeElement))
      panel.current?.focus({ preventScroll: true })
    root?.setAttribute('aria-hidden', 'true')
    if (gutterWidth > 0) {
      // Preserve the page width while letting the backdrop cover the viewport.
      body.style.paddingInlineEnd = `calc(${getComputedStyle(body).paddingInlineEnd} + ${gutterWidth}px)`
      viewport.style.scrollbarGutter = 'auto'
    }
    const unlockScroll = lockPageScroll()
    function onKey(event: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== panel.current) return
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        if (!pending.current) close.current()
      }
      if (event.key !== 'Tab') return
      const items = Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]',
        ) ?? [],
      ).filter((el) => el.getClientRects().length > 0)
      const first = items[0],
        last = items[items.length - 1]
      if (!first) {
        event.preventDefault()
        panel.current?.focus()
      } else if (
        event.shiftKey &&
        (document.activeElement === first || !items.includes(document.activeElement as HTMLElement))
      ) {
        event.preventDefault()
        last.focus()
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !items.includes(document.activeElement as HTMLElement))
      ) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      unlockScroll()
      if (gutterWidth > 0) {
        body.style.paddingInlineEnd = padding
        viewport.style.scrollbarGutter = scrollbarGutter
      }
      if (root) {
        root.inert = previousInert
        if (previousAriaHidden === null) root.removeAttribute('aria-hidden')
        else root.setAttribute('aria-hidden', previousAriaHidden)
      }
      if (previous?.isConnected) previous.focus({ preventScroll: true })
      else if (quickAdd)
        root?.querySelector<HTMLElement>('.notebook-add-button')?.focus({ preventScroll: true })
    }
  }, [quickAdd])
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0)
    const field = quickAdd
      ? body.current?.querySelector<HTMLElement>('[data-quick-add-first]')
      : null
    ;(field ?? panel.current)?.focus({ preventScroll: true })
  }, [title, entryKey, quickAdd])
  return createPortal(
    <DraftContext.Provider value={{ setDirty, leave }}>
      <div ref={layer} className="entry-dialog-layer" data-study-mode={studyMode}>
        <div
          className="entry-dialog-backdrop animate-overlay"
          onClick={() => {
            if (!busy) void leave(onClose)
          }}
        />
        <aside
          ref={panel}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-busy={busy}
          className={`entry-dialog ${quickAdd ? 'quick-add-panel' : 'animate-panel'}${form ? ' entry-dialog-form' : ''}${compact ? ' entry-dialog-compact' : ''}`}
        >
          <header className="entry-dialog-header">
            <div>
              {eyebrow && <p className="entry-dialog-eyebrow">{eyebrow}</p>}
              <h2 id={titleId} className={entryTitle ? 'sr-only' : undefined}>
                {title}
              </h2>
              {subtitle && <p className="entry-dialog-position">{subtitle}</p>}
            </div>
            <div className="entry-dialog-tools">
              {navigation}
              <button
                type="button"
                className="entry-dialog-icon"
                onClick={() => void leave(onClose)}
                disabled={busy}
                aria-label={t('common.close')}
                title={t('common.close')}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          </header>
          <div ref={body} className="entry-dialog-body">
            {children}
          </div>
          {footer && <footer className="entry-dialog-footer">{footer}</footer>}
        </aside>
      </div>
    </DraftContext.Provider>,
    document.body,
  )
}

export function EntryFormActions({
  formId,
  submitting,
  submitLabel,
  submittingLabel,
  onCancel,
}: {
  formId: string
  submitting: boolean
  submitLabel: string
  submittingLabel: string
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const { leave } = useContext(DraftContext)
  return (
    <div className="entry-dialog-save">
      <button
        type="button"
        className="btn-ghost"
        onClick={() => leave(onCancel, true)}
        disabled={submitting}
      >
        {t('common.cancel')}
      </button>
      <button type="submit" form={formId} className="btn-primary" disabled={submitting}>
        {submitting ? submittingLabel : submitLabel}
      </button>
    </div>
  )
}

export function EntryNavigation({
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  busy = false,
}: {
  hasPrevious: boolean
  hasNext: boolean
  onPrevious: () => void
  onNext: () => void
  busy?: boolean
}) {
  const { t } = useTranslation()
  const { leave } = useContext(DraftContext)
  const navigation = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (
        dialogs[dialogs.length - 1] !== navigation.current?.closest('[role="dialog"]') ||
        busy ||
        event.defaultPrevented
      )
        return
      if (
        (event.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')
      )
        return
      if (event.key === 'ArrowLeft' && hasPrevious) {
        event.preventDefault()
        leave(onPrevious)
      }
      if (event.key === 'ArrowRight' && hasNext) {
        event.preventDefault()
        leave(onNext)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, hasPrevious, hasNext, onPrevious, onNext, leave])
  return (
    <div ref={navigation} className="entry-dialog-nav">
      {(['previous', 'next'] as const).map((direction) => (
        <button
          type="button"
          key={direction}
          className="entry-dialog-icon"
          disabled={busy || !(direction === 'previous' ? hasPrevious : hasNext)}
          onClick={() => leave(direction === 'previous' ? onPrevious : onNext)}
          title={t(`editor.${direction}`)}
          aria-label={t(`editor.${direction}`)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d={direction === 'previous' ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'} />
          </svg>
        </button>
      ))}
    </div>
  )
}
