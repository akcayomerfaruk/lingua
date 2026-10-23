import { useBlocker } from 'react-router-dom'
import { DraftContext } from '../hooks/useDraftGuard'
import { useConfirm } from '../hooks/useConfirm'
import { useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'


export function EntryDialog({ title, eyebrow, children, footer, navigation, entryKey, busy = false, onClose }: {
  title: string; eyebrow?: string; children: ReactNode; footer?: ReactNode
  navigation?: ReactNode; entryKey?: number; busy?: boolean; onClose: () => void
}) {
  const { t } = useTranslation()
  const [dirty, setDirty] = useState(false)
  const confirm = useConfirm()
  const asking = useRef(false)
  const leave = useCallback(async (action: () => void) => {
    if (busy || asking.current) return
    asking.current = true
    try {
      if (!dirty || await confirm({message: t('reliability.unsaved'), confirmLabel: t('reliability.leave'), cancelLabel: t('reliability.stay')})) action()
    } finally { asking.current = false }
  }, [busy, dirty, confirm, t])
  const blocker = useBlocker(dirty)
  useEffect(() => {
    if (blocker.state === 'blocked') {
      let proceeding = false
      void leave(() => {proceeding = true; blocker.proceed()}).then(() => {
        if (!proceeding && blocker.state === 'blocked') blocker.reset()
      })
    }
  }, [blocker, leave])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {if (dirty) {event.preventDefault(); event.returnValue = ''}}
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const titleId = useId()
  const panel = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  const pending = useRef(busy)
  useEffect(() => { close.current = () => {void leave(onClose)}; pending.current = busy }, [onClose, busy, leave])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
    document.body.style.overflow = 'hidden'
    function onKey(event: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== panel.current) return
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        if (!pending.current) close.current()
      }
      if (event.key !== 'Tab') return
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]') ?? []).filter(el => el.getClientRects().length > 0)
      const first = items[0], last = items[items.length - 1]
      if (!first) { event.preventDefault(); panel.current?.focus() }
      else if (event.shiftKey && (document.activeElement === first || !items.includes(document.activeElement as HTMLElement))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !items.includes(document.activeElement as HTMLElement))) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (previous?.isConnected) previous.focus()
    }
  }, [])
  useEffect(() => { body.current?.scrollTo(0, 0); panel.current?.focus() }, [title, entryKey])
  return createPortal(<DraftContext.Provider value={{setDirty, leave}}><div className="entry-dialog-layer">
    <div className="entry-dialog-backdrop animate-overlay" onClick={() => { if (!busy) void leave(onClose) }} />
    <aside ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={busy} className="entry-dialog animate-panel">
      <header className="entry-dialog-header">
        <div>{eyebrow && <p className="entry-dialog-eyebrow">{eyebrow}</p>}<h2 id={titleId}>{title}</h2></div>
        <div className="entry-dialog-tools">{navigation}<button type="button" className="entry-dialog-icon" onClick={() => void leave(onClose)} disabled={busy} aria-label={t('common.close')} title={t('common.close')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div>
      </header>
      <div ref={body} className="entry-dialog-body drawer-scroll">{children}</div>
      {footer && <footer className="entry-dialog-footer">{footer}</footer>}
    </aside>
  </div></DraftContext.Provider>, document.body)
}

export function EntryFormActions({ formId, submitting, submitLabel, submittingLabel, onCancel }: {
  formId: string; submitting: boolean; submitLabel: string; submittingLabel: string; onCancel: () => void
}) {
  const { t } = useTranslation()
  const {leave} = useContext(DraftContext)
  return <div className="entry-dialog-save"><button type="button" className="btn-ghost" onClick={() => leave(onCancel)} disabled={submitting}>{t('common.cancel')}</button><button type="submit" form={formId} className="btn-primary" disabled={submitting}>{submitting ? submittingLabel : submitLabel}</button></div>
}

export function EntryNavigation({ hasPrevious, hasNext, onPrevious, onNext, busy = false }: {
  hasPrevious: boolean; hasNext: boolean; onPrevious: () => void; onNext: () => void; busy?: boolean
}) {
  const { t } = useTranslation()
  const {leave} = useContext(DraftContext)
  const navigation = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== navigation.current?.closest('[role="dialog"]') || busy || event.defaultPrevented) return
      if ((event.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (event.key === 'ArrowLeft' && hasPrevious) { event.preventDefault(); leave(onPrevious) }
      if (event.key === 'ArrowRight' && hasNext) { event.preventDefault(); leave(onNext) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, hasPrevious, hasNext, onPrevious, onNext, leave])
  return <div ref={navigation} className="entry-dialog-nav">{(['previous', 'next'] as const).map(direction => <button type="button" key={direction} className="entry-dialog-icon" disabled={busy || !(direction === 'previous' ? hasPrevious : hasNext)} onClick={() => leave(direction === 'previous' ? onPrevious : onNext)} title={t(`editor.${direction}`)} aria-label={t(`editor.${direction}`)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={direction === 'previous' ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'} /></svg></button>)}</div>
}
