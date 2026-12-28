import { cloneElement, useEffect, useState, type ReactElement } from 'react'

/** Keeps a closed menu on screen, as it was, for the moment it needs to fade out. */
export function MenuPresence({
  children,
}: {
  children:
    ReactElement<{ inert?: boolean; 'aria-hidden'?: boolean; 'data-closing'?: boolean }> | false
}) {
  const [shown, setShown] = useState(children)
  if (children && children !== shown) setShown(children)
  const closing = !children && !!shown
  useEffect(() => {
    if (!closing) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => setShown(false), still ? 0 : 130)
    return () => window.clearTimeout(timer)
  }, [closing])
  if (children) return children
  return shown
    ? cloneElement(shown, { inert: true, 'aria-hidden': true, 'data-closing': true })
    : null
}
