import { createContext, useContext, useLayoutEffect, useState } from 'react'

export const DraftContext = createContext<{
  setDirty: (dirty: boolean) => void
  /** `closing`: the dialog itself closes, so the question can also be answered by saving. */
  leave: (action: () => void, closing?: boolean) => void
}>({ setDirty: () => {}, leave: (action) => action() })

// Compare with the mounted record, including programmatic AI edits.
export function useDraftGuard(value: unknown) {
  const { setDirty } = useContext(DraftContext)
  const [initial] = useState(() => JSON.stringify(value))
  const dirty = JSON.stringify(value) !== initial
  useLayoutEffect(() => {
    setDirty(dirty)
    return () => setDirty(false)
  }, [dirty, setDirty])
}
