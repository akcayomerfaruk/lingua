import { useLayoutEffect, type RefObject } from 'react'
import { placeFieldMenu, showOnTop } from '../lib/menuPlacement'

/**
 * Keeps the list of a field above everything else and beside its field. It takes no room in the form,
 * and no dialog or scrolling page around it can cut it off. The panel needs `popover="manual"`.
 */
export function useFieldMenu(
  open: boolean,
  field: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const list = panel.current
    if (!open || !list) return
    showOnTop(list)
    const place = () => {
      if (field.current && trigger.current) placeFieldMenu(field.current, trigger.current, list)
    }
    place()
    const scroll = (event: Event) => {
      if (event.target !== list && !list.contains(event.target as Node)) place()
    }
    // The form may still be growing or shrinking while the list is open.
    const observer = new ResizeObserver(place)
    if (field.current) observer.observe(field.current)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', place)
    }
  }, [open, field, trigger, panel])
}
