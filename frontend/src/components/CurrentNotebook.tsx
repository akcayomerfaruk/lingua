import { useTranslation } from 'react-i18next'
import type { Language } from '../types'
import { langName } from '../lib/langName'


export function CurrentNotebook({ selected, loading, error }: {
  selected?: Language
  loading: boolean
  error: boolean
}) {
  const { t } = useTranslation()
  return <div className="current-notebook">
    <p className="notebook-eyebrow">{t('desk.current')}</p>
    {loading ? <p role="status">{t('common.loading')}</p> : error ? <p role="alert">{t('desk.loadError')}</p> : selected &&
      <div className="current-notebook-details">
        <span className="notebook-mini-cover" aria-hidden="true">{selected.code.slice(0, 2).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <strong>{langName(t, selected.code, selected.name)}</strong>
          <small>{t('notebook.native', { language: langName(t, selected.native_language.code, selected.native_language.name) })}</small>
          {selected.helper_languages.length > 0 && <small>{t('languages.helperLabel')}: {selected.helper_languages.map(h => langName(t, h.code, h.name)).join(', ')}</small>}
        </div>
      </div>}
  </div>
}
