import {createContext, useContext} from 'react'
export interface ConfirmOptions {
  title?: string
  message: string
  danger?: boolean
  confirmLabel?: string
  cancelLabel?: string
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

export const ConfirmContext = createContext<ConfirmFn>(() => Promise.resolve(false))

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext)
}

