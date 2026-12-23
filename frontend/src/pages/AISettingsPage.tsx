import { useState } from 'react'
import { SegmentedControl } from '../components/SegmentedControl'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { AISettings, Chain } from '../api/practice'
import { aiSections, aiSettingsApi } from '../api/aiModels'
import { ApiError } from '../api/client'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { NotebookChevron } from '../components/NotebookChevron'
import { MenuOption, NotebookMenu } from '../components/NotebookMenu'
import { SignOutButton } from '../components/SignOutButton'
import { useAccount } from '../hooks/useAccount'
import { SettingsBackButton } from '../components/SettingsBackButton'
import { UiLangDropdown } from '../components/UiLangDropdown'

export function AISettingsPage() {
  const { t } = useTranslation()
  const session = useAccount()
  const query = useQuery({ queryKey: ['ai-settings'], queryFn: aiSettingsApi.read })
  const qc = useQueryClient()
  const [draft, setDraft] = useState<AISettings | null>(null)
  const [busy, setBusy] = useState(false)
  const notify = useOperationNotification()
  const [section, setSection] = useState<'text' | 'live' | 'speech'>('text')
  const value = draft ?? query.data
  const catalog = value?.catalog?.[section] ?? []
  const options =
    section === 'text'
      ? [...catalog].sort((left, right) => left.localeCompare(right, 'en', { numeric: true }))
      : catalog

  async function save() {
    if (!value) return
    setBusy(true)
    try {
      const result = await aiSettingsApi.save(value)
      qc.setQueryData(['ai-settings'], result)
      // The lesson's "choose another model" list starts from the saved model.
      void qc.invalidateQueries({ queryKey: ['ai-models'] })
      setDraft(null)
      notify(t('studio.settingsSaved'))
    } catch (e) {
      notify(
        t(`studio.errors.${e instanceof ApiError ? e.code : 'provider_unavailable'}`, {
          defaultValue: t('studio.error'),
        }),
        'error',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="notebook-spread studio-settings">
      <header className="spread-heading">
        <SettingsBackButton />
        <h1 className="desk-title">{t('studio.aiTitle')}</h1>
      </header>
      <div className="settings-language">
        <span>{t('notebook.interfaceLanguage')}</span>
        <UiLangDropdown />
      </div>
      {session && (
        <div className="settings-language">
          <span>{session.account.email}</span>
          <SignOutButton />
        </div>
      )}
      {query.isError && (
        <button className="btn-secondary" onClick={() => void query.refetch()}>
          {t('insights.retry')}
        </button>
      )}
      {!value ? (
        <p>{t('common.loading')}</p>
      ) : (
        <>
          <SegmentedControl
            className="is-boxed ai-sections"
            label={t('studio.aiTitle')}
            value={section}
            onChange={setSection}
            options={aiSections.map((kind) => ({
              value: kind,
              label: (
                <>
                  <span>{t(`studio.chain.${kind}`)}</span>
                  <small>{value[kind].models[0].replace('gemini-', 'Gemini ')}</small>
                </>
              ),
            }))}
          />
          <section className="studio-chain ai-chain-card" key={section}>
            <h2>{t(`studio.chain.${section}`)}</h2>
            <p>{t(`studio.chain.${section}Hint`)}</p>
            <ChainEditor
              chain={value[section]}
              catalog={options}
              onChange={(models) =>
                setDraft({ ...value, [section]: { models, auto_fallback: false } })
              }
            />
          </section>
          <div className="studio-actions ai-save-bar">
            <button
              className="btn-secondary spread-action"
              disabled={busy || !draft}
              onClick={() => setDraft(null)}
            >
              {t('common.cancel')}
            </button>
            <button
              className="btn-primary spread-action"
              disabled={busy || !draft}
              onClick={() => void save()}
            >
              {t('common.save')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function ChainEditor({
  chain,
  catalog,
  onChange,
}: {
  chain: Chain
  catalog: string[]
  onChange: (models: string[]) => void
}) {
  const { t } = useTranslation()
  const selected = chain.models[0]
  const models = [...new Set([...catalog, selected])]
  const title = (model: string) => model.replace('gemini-', 'Gemini ').replaceAll('-', ' ')
  const summary = (
    <span>
      <small>{t('studio.selectedModel')}</small>
      <strong>{title(selected)}</strong>
      <code>{selected}</code>
    </span>
  )
  return (
    <div className="studio-model-list ai-model-editor">
      {models.length === 1 ? (
        <div className="ai-primary">{summary}</div>
      ) : (
        <NotebookMenu
          triggerClass="ai-primary"
          label={`${t('studio.chooseModel')} · ${title(selected)}`}
          panelLabel={t('studio.chooseModel')}
          panelClass="ai-model-options"
          trigger={summary}
          chevron={
            <span className="ai-model-chevron">
              <NotebookChevron />
            </span>
          }
        >
          {(close) =>
            models.map((model) => (
              <MenuOption
                key={model}
                selected={selected === model}
                onSelect={() => {
                  close()
                  if (model !== selected) onChange([model])
                }}
              >
                <strong>{title(model)}</strong>
                <small>{model}</small>
              </MenuOption>
            ))
          }
        </NotebookMenu>
      )}
    </div>
  )
}
