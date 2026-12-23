import { visibleTop } from './menuPlacement'

export function focusStudy(element: HTMLElement | null) {
  if (!element) return
  element.focus({ preventScroll: true })
  const box = element.getBoundingClientRect()
  if (box.top < visibleTop() + 12 || box.top > window.innerHeight - 100)
    element.scrollIntoView({ block: 'start', behavior: 'instant' })
}
