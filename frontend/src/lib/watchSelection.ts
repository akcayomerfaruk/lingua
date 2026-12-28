/** Calls `capture` once the marked text, or its place on the screen, has settled. Returns how to stop. */
export function watchSelection(capture: () => void, delay: number) {
  let timer: ReturnType<typeof setTimeout>
  const changed = () => {
    clearTimeout(timer)
    timer = setTimeout(capture, delay)
  }
  changed()
  document.addEventListener('selectionchange', changed)
  window.addEventListener('scroll', changed, true)
  window.addEventListener('resize', changed)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('selectionchange', changed)
    window.removeEventListener('scroll', changed, true)
    window.removeEventListener('resize', changed)
  }
}
