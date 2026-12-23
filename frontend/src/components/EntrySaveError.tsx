import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'

/** Says why an edit was not saved. Nothing typed is lost until the user asks for the newer version. */
export function EntrySaveError({ error, onReload }: { error: unknown; onReload: () => void }) {
  const { t } = useTranslation()
  if (!error) return null
  const changed = error instanceof ApiError && error.code === 'entry_changed'
  return (
    <div role="alert" className="mb-4 text-sm leading-6 text-rose-600">
      <p>{t(changed ? 'errors.entryChanged' : 'desk.saveError')}</p>
      {changed && (
        <button type="button" className="btn-secondary mt-2" onClick={onReload}>
          {t('errors.loadLatest')}
        </button>
      )}
    </div>
  )
}
