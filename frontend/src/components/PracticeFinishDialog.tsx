import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceCards } from './ChoiceCards'
import { Modal } from './Modal'
import { ErrorNotice } from './ErrorNotice'

/** Ends a practice. The sound practices ask here whether their content is kept or deleted. */
export function PracticeFinishDialog({
  title,
  archive = false,
  onArchive,
  keepHint,
  busy,
  locked = false,
  blocked = false,
  error,
  children,
  finishLabel,
  onReview,
  reviewing = false,
  onClose,
  onFinish,
}: {
  title?: string
  archive?: boolean
  /** Left out where every practice is kept. */
  onArchive?: (archive: boolean) => void
  keepHint?: string
  busy: boolean
  /** An earlier attempt may have been carried out, so the answer can no longer change. */
  locked?: boolean
  /** Something still has to be sent first. */
  blocked?: boolean
  error?: string
  children?: ReactNode
  finishLabel?: string
  /** Offers a review first; it then takes the place of the main button. */
  onReview?: () => void
  reviewing?: boolean
  onClose: () => void
  onFinish: () => void
}) {
  const { t } = useTranslation()
  return (
    <Modal
      title={title ?? t('studio.finish')}
      onClose={onClose}
      busy={busy}
      maxWidth="max-w-lg"
      footer={
        <>
          <button type="button" className="btn-ghost" disabled={busy || locked} onClick={onClose}>
            {t('reading.return')}
          </button>
          <button
            type="button"
            className={onReview ? 'btn-secondary' : 'btn-primary'}
            disabled={busy || blocked}
            onClick={onFinish}
          >
            {finishLabel ?? t('reading.history.finishAction')}
          </button>
          {onReview && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy || blocked || locked}
              onClick={onReview}
            >
              {t(reviewing ? 'chat.analyzing' : 'chat.reviewBeforeFinish')}
            </button>
          )}
        </>
      }
    >
      <div className="dialog-stack">
        {children}
        {onArchive && (
          <ChoiceCards
            label={t('practiceArchive.question')}
            value={archive ? 'keep' : 'discard'}
            disabled={busy || locked}
            onChange={(value) => onArchive(value === 'keep')}
            choices={[
              {
                value: 'keep',
                icon: 'journal',
                title: t('reading.history.keep'),
                hint: keepHint ?? t('practiceArchive.keepHint'),
              },
              {
                value: 'discard',
                icon: 'delete',
                title: t('practiceArchive.discard'),
                hint: t('practiceArchive.discardHint'),
              },
            ]}
          />
        )}
        {error && <ErrorNotice>{error}</ErrorNotice>}
      </div>
    </Modal>
  )
}
