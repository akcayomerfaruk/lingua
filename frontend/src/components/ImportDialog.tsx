import { useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorNotice } from './ErrorNotice'
import { ImportPreview } from './ImportPreview'
import { Modal } from './Modal'
import { TransferIcon } from './NotebookListControls'

/**
 * The window of both imports. It starts as a place for the file; once one is read, its settings stand
 * on the left and the entries it holds on the right.
 */
export function ImportDialog({
  title,
  hint,
  busy,
  reading,
  error,
  rows,
  result,
  confirmLabel,
  confirmDisabled,
  onConfirm,
  onTemplate,
  onFile,
  onChangeFile,
  onClose,
  children,
}: {
  title: string
  hint: string
  busy: boolean
  reading: boolean
  /** Why the chosen file could not be read. */
  error?: ReactNode
  /** Null until a file has been read. */
  rows: ComponentProps<typeof ImportPreview>['rows'] | null
  /** What was imported; takes the place of everything else. */
  result?: ReactNode
  confirmLabel: string
  confirmDisabled: boolean
  onConfirm: () => void
  onTemplate: () => void
  onFile: (file: File) => void
  onChangeFile: () => void
  onClose: () => void
  /** The settings of the read file. */
  children: ReactNode
}) {
  const { t } = useTranslation()
  const chosen = rows !== null
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      maxWidth={chosen && !result ? 'max-w-4xl' : 'max-w-lg'}
      className="library-modal import-dialog is-spread"
      footer={
        result ? (
          <button type="button" className="btn-primary" onClick={onClose}>
            {t('common.close')}
          </button>
        ) : (
          <>
            <button
              type="button"
              className={chosen ? 'btn-ghost import-aside' : 'import-aside import-template'}
              disabled={busy || reading}
              onClick={chosen ? onChangeFile : onTemplate}
            >
              {!chosen && <TransferIcon importing />}
              {t(chosen ? 'library.changeFile' : 'library.template')}
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>
              {t('common.cancel')}
            </button>
            {chosen && (
              <button
                type="button"
                className="btn-primary"
                disabled={busy || confirmDisabled}
                onClick={onConfirm}
              >
                {busy ? t('common.adding') : confirmLabel}
              </button>
            )}
          </>
        )
      }
    >
      {result ? (
        <div className="dialog-stack">{result}</div>
      ) : chosen ? (
        <fieldset disabled={busy} className="entry-form-layout">
          <div className="import-steps">{children}</div>
          <ImportPreview rows={rows} />
        </fieldset>
      ) : (
        <div className="import-steps">
          <p>{hint}</p>
          <FileDrop onFile={onFile} />
          {reading && <p role="status">{t('common.loading')}</p>}
          {error && <ErrorNotice>{error}</ErrorNotice>}
        </div>
      )}
    </Modal>
  )
}

function FileDrop({ onFile }: { onFile: (file: File) => void }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".csv,.txt"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onFile(file)
          event.target.value = ''
        }}
      />
      <button
        type="button"
        className={`import-drop${over ? ' is-over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          const file = event.dataTransfer.files[0]
          if (file) onFile(file)
        }}
      >
        <TransferIcon importing />
        {t('words.importDropHint')}
      </button>
    </>
  )
}
