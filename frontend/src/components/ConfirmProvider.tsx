import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConfirmationDialog } from './ConfirmationDialog'
import { ConfirmContext, type ConfirmOptions, type ConfirmFn } from '../hooks/useConfirm'

interface PendingState {
  options: ConfirmOptions
  resolve: (result: boolean) => void
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<PendingState | null>(null)

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => setPending({ options, resolve }))
  }, [])

  function close(result: boolean) {
    pending?.resolve(result)
    setPending(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <ConfirmationDialog
          title={pending.options.title ?? t('common.confirmTitle')}
          danger={pending.options.danger}
          kind={pending.options.kind}
          confirmLabel={pending.options.confirmLabel}
          cancelLabel={pending.options.cancelLabel}
          onConfirm={() => close(true)}
          onCancel={() => close(false)}
          entry={pending.options.entry}
          onSave={
            pending.options.onSave &&
            (() => {
              close(false)
              pending.options.onSave?.()
            })
          }
        >
          <p>{pending.options.message}</p>
        </ConfirmationDialog>
      )}
    </ConfirmContext.Provider>
  )
}
