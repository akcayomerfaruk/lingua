const FOCUSABLE =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]'

/** The keyboard inside a dialog: Tab goes round in it and Escape asks to close it. Only the topmost one listens. */
export function handleDialogKey(
  event: KeyboardEvent,
  panel: HTMLElement | null,
  onEscape: () => void,
) {
  const dialogs = document.querySelectorAll('[aria-modal="true"]')
  if (!panel || dialogs[dialogs.length - 1] !== panel) return
  if (event.key === 'Escape' && !event.defaultPrevented) {
    event.preventDefault()
    onEscape()
  }
  if (event.key !== 'Tab') return
  const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (item) => item.getClientRects().length > 0,
  )
  const focused = document.activeElement
  const outside = focused === panel || !panel.contains(focused)
  const edge = event.shiftKey ? items[0] : items[items.length - 1]
  if (items.length && focused !== edge && !outside) return
  event.preventDefault()
  const target = event.shiftKey ? items[items.length - 1] : items[0]
  ;(target ?? panel).focus()
}
