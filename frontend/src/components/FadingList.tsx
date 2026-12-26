import { useEffect, useState, type ReactNode } from 'react'

/** As long as the transition of .fading-item. */
const FADE = 260

/** Shows the items one below the other; one taken off the list fades while the others close up. */
export function FadingList<T>({
  items,
  keyOf,
  children,
}: {
  items: T[]
  keyOf: (item: T) => string | number
  children: (item: T) => ReactNode
}) {
  const [shown, setShown] = useState(() => ({
    items,
    rows: items.map((item) => ({ item, leaving: false })),
  }))
  if (shown.items !== items) {
    const left = new Map(items.map((item) => [keyOf(item), item]))
    const rows = shown.rows.map((row) => {
      const item = left.get(keyOf(row.item))
      left.delete(keyOf(row.item))
      return item ? { item, leaving: false } : { ...row, leaving: true }
    })
    setShown({
      items,
      rows: [...rows, ...[...left.values()].map((item) => ({ item, leaving: false }))],
    })
  }
  const leaving = shown.rows.filter((row) => row.leaving).map((row) => keyOf(row.item))
  const leavingKeys = leaving.join()
  useEffect(() => {
    if (!leavingKeys) return
    const timer = window.setTimeout(
      () =>
        setShown((current) => ({ ...current, rows: current.rows.filter((row) => !row.leaving) })),
      FADE,
    )
    return () => window.clearTimeout(timer)
  }, [leavingKeys])

  return shown.rows.map(({ item, leaving }) => (
    <div key={keyOf(item)} className={`fading-item ${leaving ? 'is-leaving' : ''}`} inert={leaving}>
      <div>{children(item)}</div>
    </div>
  ))
}
