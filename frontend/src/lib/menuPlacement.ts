const EDGE = 8

/** The highest visible line: except on phones the top bar stays over the page. */
export function visibleTop() {
  const bar = document.querySelector('.notebook-masthead')
  return Math.max(0, bar?.getBoundingClientRect().bottom ?? 0)
}

/** The lowest visible line: on phones the section bar covers the bottom of the window. */
export function visibleBottom() {
  const bar = document.querySelector('.desk-navigation')
  return bar && getComputedStyle(bar).position === 'fixed'
    ? bar.getBoundingClientRect().top
    : window.innerHeight
}

/** Opens a menu on the side with room for it and keeps all of it, or a scrolling part of it, in view. */
export function placeMenu(trigger: HTMLElement, panel: HTMLElement) {
  panel.style.maxHeight = ''
  panel.style.translate = ''
  delete panel.dataset.side
  const button = trigger.getBoundingClientRect()
  const gap = Math.max(0, panel.getBoundingClientRect().top - button.bottom)
  const needed = panel.scrollHeight + panel.offsetHeight - panel.clientHeight
  const below = visibleBottom() - EDGE - gap - button.bottom
  const above = button.top - visibleTop() - EDGE - gap
  // A long list scrolls below its button; it opens upwards only when little would show.
  const up = below < Math.min(needed, 200) && above > below
  panel.dataset.side = up ? 'top' : 'bottom'
  panel.style.maxHeight = `${Math.max(96, Math.floor(up ? above : below))}px`
  const { left, right } = panel.getBoundingClientRect()
  const width = document.documentElement.clientWidth
  const shift =
    left < EDGE
      ? EDGE - left
      : right > width - EDGE
        ? Math.max(EDGE - left, width - EDGE - right)
        : 0
  if (shift) panel.style.translate = `${Math.round(shift)}px 0`
}

/** Lifts a panel with `popover="manual"` above the page, the dialogs and everything that clips. */
export function showOnTop(panel: HTMLElement) {
  if (!panel.matches(':popover-open')) panel.showPopover()
}

/** The right edge of the page, before the strip that is kept free for the scrollbar. */
function pageRight() {
  const page = document.documentElement
  return Math.min(page.clientWidth, page.getBoundingClientRect().right)
}

/** The part of the window a control may use: a dialog covers the bars of the page. */
function windowFor(control: HTMLElement) {
  return control.closest('[aria-modal="true"]')
    ? { top: 0, bottom: window.innerHeight }
    : { top: visibleTop(), bottom: visibleBottom() }
}

/** Puts the list of a field below it, or above it when there is more room, as wide as the field. */
export function placeFieldMenu(field: HTMLElement, trigger: HTMLElement, panel: HTMLElement) {
  const gap = 6
  const { top, bottom } = windowFor(field)
  const line = field.getBoundingClientRect()
  const button = trigger.getBoundingClientRect()
  // A field that was scrolled out of its dialog or page takes its list along.
  const pane = field.closest('.modal-body, .entry-dialog-body')?.getBoundingClientRect()
  panel.style.visibility =
    button.bottom < Math.max(top, pane?.top ?? 0) ||
    button.top > Math.min(bottom, pane?.bottom ?? Infinity)
      ? 'hidden'
      : ''
  panel.style.maxHeight = ''
  panel.style.minWidth = `${line.width}px`
  panel.style.maxWidth = `${Math.min(window.innerWidth - 2 * EDGE, Math.max(line.width, 280))}px`
  const wanted = panel.offsetHeight
  const below = bottom - EDGE - gap - button.bottom
  const above = button.top - top - EDGE - gap
  const up = below < Math.min(wanted, 200) && above > below
  const height = Math.min(wanted, Math.max(96, Math.floor(up ? above : below)))
  panel.style.maxHeight = `${height}px`
  // Measured now, because a scrolling list is wider by its scrollbar.
  const width = panel.offsetWidth
  const right = pageRight() - EDGE
  const left = line.left + width > right ? line.right - width : line.left
  panel.style.left = `${Math.max(EDGE, Math.min(left, right - width))}px`
  panel.style.top = `${up ? button.top - gap - height : button.bottom + gap}px`
}

/** Puts a short text above a control, or below it when the top of the window is too close. */
export function placeTooltip(control: HTMLElement, bubble: HTMLElement) {
  const gap = 7
  const box = control.getBoundingClientRect()
  const middle = box.left + box.width / 2 - bubble.offsetWidth / 2
  const right = pageRight() - EDGE - bubble.offsetWidth
  const above = box.top - gap - bubble.offsetHeight
  bubble.style.left = `${Math.max(EDGE, Math.min(middle, right))}px`
  bubble.style.top = `${above >= windowFor(control).top + 4 ? above : box.bottom + gap}px`
}
