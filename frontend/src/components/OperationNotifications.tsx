import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { OperationNotificationContext, type NotificationTone } from '../hooks/useOperationNotification'

export function OperationNotificationCard({children, tone = 'success', action, remaining}: {
  children: ReactNode; tone?: NotificationTone; action?: ReactNode; remaining?: number
}) {
  return <section className={`operation-notification-card is-${tone}`}>
    <svg className="operation-notification-icon" aria-hidden="true" viewBox="0 0 32 32" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <circle className="operation-notification-track" cx="16" cy="16" r="13" />
      <circle className="operation-notification-ring" cx="16" cy="16" r="13" pathLength="1" transform="rotate(-90 16 16)" />
      <path className="operation-notification-mark" d={tone === 'success' ? 'm10.5 16 3.7 3.7 7.4-7.4' : tone === 'error' ? 'm12 12 8 8m0-8-8 8' : 'M16 10.5v6m0 4.5h.01'} pathLength="1" />
    </svg>
    <div className="operation-notification-content" role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
    {action}
    {remaining !== undefined && <div className="operation-notification-time" aria-hidden="true" style={{transform: `scaleX(${remaining})`}} />}
  </section>
}

type Toast = {id: number; lines: string[]; tone: NotificationTone}

export function OperationNotifications({children, persistent}: {children: ReactNode; persistent: ReactNode}) {
  const [items, setItems] = useState<Toast[]>([])
  const sequence = useRef(0)
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const pending = timers.current
    return () => {pending.forEach(timer => window.clearTimeout(timer)); pending.clear()}
  }, [])

  const notify = useCallback((message: string | string[], tone: NotificationTone = 'success') => {
    const id = ++sequence.current
    const lines = Array.isArray(message) ? message : [message]
    if (!lines.length) return
    setItems(current => [...current.slice(-2), {id, lines, tone}])
    const timer = window.setTimeout(() => {
      setItems(current => current.filter(item => item.id !== id))
      timers.current.delete(timer)
    }, lines.length > 1 || tone !== 'success' ? 4800 : 3200)
    timers.current.add(timer)
  }, [])

  return <OperationNotificationContext.Provider value={notify}>
    {children}
    {createPortal(<div className="operation-notification-stack">
      {persistent}
      {items.map(item => <OperationNotificationCard key={item.id} tone={item.tone}>
        {item.lines.map((line, index) => <strong key={index}>{line}</strong>)}
      </OperationNotificationCard>)}
    </div>, document.body)}
  </OperationNotificationContext.Provider>
}
