import { useEffect, useId, useRef, useState } from 'react'

// A disclosure, not an ARIA menu: its ordinary buttons retain native Tab behavior.
export function useNotebookPopover() {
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
  return { open, setOpen, ref, id, onKeyDown: (event: React.KeyboardEvent) => {
    if (open && event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      ref.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
    }
  } }
}
