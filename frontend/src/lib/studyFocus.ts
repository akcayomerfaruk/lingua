export function focusStudy(element: HTMLElement | null) {
  if (!element) return
  element.focus({ preventScroll: true })
  const box = element.getBoundingClientRect()
  if (box.top < 12 || box.top > window.innerHeight - 100)
    element.scrollIntoView({ block: 'start', behavior: 'instant' })
}
