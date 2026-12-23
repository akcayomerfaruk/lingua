let lockCount = 0
let restore = () => {}

export function lockPageScroll() {
  if (lockCount === 0) {
    const { body, documentElement: page } = document
    const previous = {
      overflow: body.style.overflow,
      padding: body.style.paddingRight,
      gutter: page.style.scrollbarGutter,
    }
    // The backdrop covers the scrollbar's room too; the padding keeps the page behind it still.
    const scrollbar = window.innerWidth - page.clientWidth
    body.style.overflow = 'hidden'
    if (scrollbar > 0) {
      page.style.scrollbarGutter = 'auto'
      body.style.paddingRight = `${scrollbar}px`
    }
    restore = () => {
      body.style.overflow = previous.overflow
      body.style.paddingRight = previous.padding
      page.style.scrollbarGutter = previous.gutter
    }
  }
  lockCount += 1

  // A panel and its confirmation can unmount in either order.
  return () => {
    lockCount -= 1
    if (lockCount === 0) restore()
  }
}
