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
