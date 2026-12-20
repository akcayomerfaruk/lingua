let lockCount = 0
let previousOverflow = ''

export function lockPageScroll() {
  const { style } = document.body
  if (lockCount === 0) {
    previousOverflow = style.overflow
    style.overflow = 'hidden'
  }
  lockCount += 1

  // A panel and its confirmation can unmount in either order.
  return () => {
    lockCount -= 1
    if (lockCount === 0) style.overflow = previousOverflow
  }
}
