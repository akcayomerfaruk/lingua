import { createContext, useContext } from 'react'

export type NotificationTone = 'success' | 'warning' | 'error'
export type NotificationAction = { label: string; onClick: () => void }

export const OperationNotificationContext = createContext<
  (message: string | string[], tone?: NotificationTone, action?: NotificationAction) => void
>(() => {})

export function useOperationNotification() {
  return useContext(OperationNotificationContext)
}
