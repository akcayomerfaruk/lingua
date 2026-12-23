import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { placeMenu } from '../lib/menuPlacement'

// A disclosure, not an ARIA menu: its ordinary buttons retain native Tab behavior.
// Arrow keys are an extra way through them.
export function useNotebookPopover({
  place = true,
  arrows = true,
}: { place?: boolean; arrows?: boolean } = {}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    function pointer(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    function focus(event: FocusEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', pointer)
    document.addEventListener('focusin', focus)
    return () => {
      document.removeEventListener('pointerdown', pointer)
      document.removeEventListener('focusin', focus)
    }
  }, [open])
  useLayoutEffect(() => {
    if (!open || !place) return
    const update = () => {
      const trigger = ref.current?.querySelector<HTMLElement>('button')
      const panel = document.getElementById(id)
      if (trigger && panel) placeMenu(trigger, panel)
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [open, place, id])

  function close() {
    setOpen(false)
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (arrows && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      const items = [
        ...(document
          .getElementById(id)
          ?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]') ?? []),
      ]
      if (!items.length) return
      event.preventDefault()
      const current = items.indexOf(document.activeElement as HTMLElement)
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : event.key === 'ArrowDown'
              ? (current + 1) % items.length
              : (current < 1 ? items.length : current) - 1
      items[next].focus()
    }
  }

  return { open, setOpen, close, ref, id, onKeyDown }
}
