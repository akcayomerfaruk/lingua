import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { ChoiceCards } from './ChoiceCards'
import { ErrorNotice } from './ErrorNotice'

export interface EntryVersion {
  title: string
  detail?: string | null
  version?: number
}

/** Says why an edit was not saved. Nothing typed is lost until the user chooses the saved version. */
export function EntrySaveError({
  error,
  mine,
  loadSaved,
  onKeepMine,
  onReload,
}: {
  error: unknown
  /** What the refused edit wanted to save. */
  mine: EntryVersion
  loadSaved: () => Promise<EntryVersion>
  /** Saves the edit over the version it was compared with. */
  onKeepMine: (version?: number) => void
  onReload: () => void
}) {
  const { t } = useTranslation()
  if (!error) return null
  if (error instanceof ApiError && error.code === 'entry_changed')
    return (
      <EntryConflict
        mine={mine}
        loadSaved={loadSaved}
        onKeepMine={onKeepMine}
        onReload={onReload}
      />
    )
  return <ErrorNotice>{t('desk.saveError')}</ErrorNotice>
}

function EntryConflict({
  mine,
  loadSaved,
  onKeepMine,
  onReload,
}: Omit<Parameters<typeof EntrySaveError>[0], 'error'>) {
  const { t } = useTranslation()
  const [choice, setChoice] = useState<'mine' | 'saved'>('mine')
  const saved = useQuery({
    queryKey: ['entry-conflict'],
    queryFn: loadSaved,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  const text = ({ title, detail }: EntryVersion) => [title, detail].filter(Boolean).join(' · ')
  return (
    <section className="entry-conflict" role="alert">
      <p>{t('errors.entryChanged')}</p>
      {saved.isError ? (
        <ErrorNotice onRetry={() => void saved.refetch()}>{t('desk.loadError')}</ErrorNotice>
      ) : (
        saved.data && (
          <ChoiceCards
            label={t('errors.entryChanged')}
            value={choice}
            onChange={setChoice}
            choices={[
              { value: 'mine', title: t('errors.yourVersion'), hint: text(mine) },
              { value: 'saved', title: t('errors.savedVersion'), hint: text(saved.data) },
            ]}
          />
        )
      )}
      <button
        type="button"
        className="btn-secondary"
        disabled={!saved.data}
        onClick={() => (choice === 'mine' ? onKeepMine(saved.data?.version) : onReload())}
      >
        {t('errors.keepChosen')}
      </button>
    </section>
  )
}
