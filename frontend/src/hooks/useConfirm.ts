import { createContext, useContext } from 'react'
export type ConfirmKind = 'delete' | 'leave'

export interface ConfirmOptions {
  title?: string
  message: string
  danger?: boolean
  /** `delete` names the act on its button; `leave` makes staying the main choice. */
  kind?: ConfirmKind
  confirmLabel?: string
  cancelLabel?: string
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

export const ConfirmContext = createContext<ConfirmFn>(() => Promise.resolve(false))

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext)
}
