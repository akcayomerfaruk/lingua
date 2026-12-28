import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { placeTooltip, showOnTop } from '../lib/menuPlacement'

/**
 * The one tooltip of the app: it names the control under the pointer or the keyboard focus from its
 * `data-tooltip`. It stands above everything, so a scrolling page or a dialog never cuts it off.
 */
export function Tooltips() {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const bubble = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const find = (node: EventTarget | null) =>
      node instanceof Element ? node.closest<HTMLElement>('[data-tooltip]') : null
    const over = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') setTarget(find(event.target))
    }
    const focus = (event: FocusEvent) => {
      const found = find(event.target)
      setTarget(found?.matches(':focus-visible') ? found : null)
    }
    const hide = () => setTarget(null)
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide()
    }
    document.addEventListener('pointerover', over)
    document.documentElement.addEventListener('pointerleave', hide)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', hide)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', hide, true)
    return () => {
      document.removeEventListener('pointerover', over)
      document.documentElement.removeEventListener('pointerleave', hide)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', hide, true)
    }
  }, [])

  useLayoutEffect(() => {
    if (!target || !bubble.current) return
    showOnTop(bubble.current)
    placeTooltip(target, bubble.current)
  }, [target])

  // The control already carries the same words as its accessible name.
  return target?.isConnected ? (
    <div ref={bubble} popover="manual" className="app-tooltip" aria-hidden="true">
      {target.dataset.tooltip}
    </div>
  ) : null
}
