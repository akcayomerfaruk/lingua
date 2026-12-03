import { createContext, useContext } from 'react'

export type NotificationTone = 'success' | 'warning' | 'error'

export const OperationNotificationContext = createContext<(message: string | string[], tone?: NotificationTone) => void>(() => {})

export function useOperationNotification() {
  return useContext(OperationNotificationContext)
}
