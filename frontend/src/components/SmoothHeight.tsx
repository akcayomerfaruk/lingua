import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const timing = { duration: 250, easing: 'ease' }

/**
 * Opens and closes its content by growing and shrinking, so what stands below glides instead of jumping.
 * With `follow` it also glides to a new height whenever the content inside changes. Content must not
 * follow inside another one that follows. Space above the content belongs inside, not in a parent's gap.
 */
export function SmoothHeight({
  open = true,
  follow = false,
  className,
  children,
}: {
  open?: boolean
  follow?: boolean
  className?: string
  children: ReactNode
}) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const running = useRef<Animation | null>(null)
  // What is there from the start does not move; only what opens later does.
  const settled = useRef(open)
  const [present, setPresent] = useState(open)
  if (open && !present) setPresent(true)

  useLayoutEffect(() => {
    const box = outer.current
    if (!box || !present) return
    if (open && settled.current) return
    settled.current = open
    const moving = running.current?.playState === 'running'
    const from = moving || !open ? box.getBoundingClientRect().height : 0
    const opacity = moving ? getComputedStyle(box).opacity : open ? 0 : 1
    running.current?.cancel()
    const to = open ? box.getBoundingClientRect().height : 0
    const animation = box.animate(
      [
        { height: `${from}px`, opacity, overflow: 'clip' },
        { height: `${to}px`, opacity: open ? 1 : 0, overflow: 'clip' },
      ],
      {
        ...timing,
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : timing.duration,
        fill: open ? 'none' : 'forwards',
      },
    )
    running.current = animation
    if (!open) animation.onfinish = () => setPresent(false)
  }, [open, present])

  useLayoutEffect(() => {
    const box = outer.current
    const content = inner.current
    if (!follow || !present || !box || !content) return
    let last = content.getBoundingClientRect()
    const observer = new ResizeObserver(() => {
      const next = content.getBoundingClientRect()
      const previous = last
      last = next
      // A new width is the window changing, not the content.
      if (next.width !== previous.width || Math.abs(next.height - previous.height) < 1) return
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const moving = running.current?.playState === 'running'
      const from = moving ? box.getBoundingClientRect().height : previous.height
      running.current?.cancel()
      running.current = box.animate(
        [
          { height: `${from}px`, overflow: 'clip' },
          { height: `${next.height}px`, overflow: 'clip' },
        ],
        timing,
      )
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [follow, present])

  if (!present) return null
  return (
    <div ref={outer} inert={!open} aria-hidden={!open || undefined}>
      <div ref={inner} className={`smooth-height-content ${className ?? ''}`}>
        {children}
      </div>
    </div>
  )
}
