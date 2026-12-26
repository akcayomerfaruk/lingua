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
  /** The record in question, shown as its card. */
  entry?: { title: string; detail?: string | null }
  /** Lets the question be answered by saving; the page then stays where it is. */
  onSave?: () => void
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

export const ConfirmContext = createContext<ConfirmFn>(() => Promise.resolve(false))

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext)
}
