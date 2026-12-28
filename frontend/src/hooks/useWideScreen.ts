import { useSyncExternalStore } from 'react'

function watch(query: string) {
  const list = window.matchMedia(query)
  function subscribe(onChange: () => void) {
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }
  return [subscribe, () => list.matches] as const
}

const wide = watch('(min-width: 60rem)')
const phone = watch('(max-width: 47.5rem)')

/** Whether both pages of the notebook are in sight; on narrow screens the left one stands on top. */
export function useWideScreen() {
  return useSyncExternalStore(...wide)
}

/** Whether the menu lies at the foot of the screen and the notebook is a pocket one. */
export function usePhone() {
  return useSyncExternalStore(...phone)
}
