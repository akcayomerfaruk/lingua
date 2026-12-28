import { useLayoutEffect, useRef } from 'react'

/**
 * Measures the selected item of a row, so that one highlight can slide between the items.
 * The row's stylesheet draws the highlight from the --tab-* values.
 */
export function useSlidingIndicator<T extends HTMLElement>(
  selected: unknown,
  find: (row: HTMLElement) => HTMLElement | null = pressedButton,
) {
  const row = useRef<T>(null)
  useLayoutEffect(() => {
    const element = row.current
    if (!element) return
    const measure = () => {
      const active = find(element)
      if (!active) {
        // The next selection appears in its place instead of sliding in.
        delete element.dataset.indicatorReady
        delete element.dataset.indicatorAnimate
        return
      }
      const rect = active.getBoundingClientRect()
      const origin = element.getBoundingClientRect()
      element.style.setProperty(
        '--tab-left',
        `${rect.left - origin.left - element.clientLeft + element.scrollLeft}px`,
      )
      element.style.setProperty(
        '--tab-top',
        `${rect.top - origin.top - element.clientTop + element.scrollTop}px`,
      )
      element.style.setProperty('--tab-width', `${rect.width}px`)
      element.style.setProperty('--tab-height', `${rect.height}px`)
      element.dataset.indicatorReady = 'true'
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    for (const item of element.children) observer.observe(item)
    // Paint the measured position once before enabling sliding.
    let frame = 0
    if (element.dataset.indicatorReady && !element.dataset.indicatorAnimate) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          element.dataset.indicatorAnimate = 'true'
        })
      })
    }
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [selected, find])
  return row
}

function pressedButton(row: HTMLElement) {
  return row.querySelector<HTMLElement>(':scope > [aria-pressed="true"]')
}
