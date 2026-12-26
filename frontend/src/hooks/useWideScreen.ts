import { useSyncExternalStore } from 'react'

const wide = window.matchMedia('(min-width: 60rem)')

function subscribe(onChange: () => void) {
  wide.addEventListener('change', onChange)
  return () => wide.removeEventListener('change', onChange)
}

/** Whether both pages of the notebook are in sight; on narrow screens the left one stands on top. */
export function useWideScreen() {
  return useSyncExternalStore(subscribe, () => wide.matches)
}
