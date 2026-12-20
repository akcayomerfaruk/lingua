import { createContext, useContext } from 'react'
import type { Account } from '../api/java/account'

/** Null with the Python backend, which has no accounts. */
export const AccountContext = createContext<{ account: Account; signOut: () => Promise<void> } | null>(null)

export function useAccount() {
  return useContext(AccountContext)
}
