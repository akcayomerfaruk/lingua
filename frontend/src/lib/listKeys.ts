const LIST_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End']

export const isListKey = (key: string) => LIST_KEYS.includes(key)

/** Where a key leads in a list of choices; the arrows go round at its ends. */
export function nextInList(key: string, index: number, length: number) {
  if (!length || key === 'Home') return 0
  if (key === 'End') return length - 1
  return (index + (key === 'ArrowDown' ? 1 : -1) + length) % length
}

/** Brings a choice into view by scrolling only its list, never the form or the page behind it. */
export function revealInList(list: HTMLElement | null, index: number) {
  const option = list?.querySelector<HTMLElement>(`[data-index="${index}"]`)
  if (!list || !option) return
  const bottom = option.offsetTop + option.offsetHeight
  if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
}
