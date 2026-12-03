import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { practiceApi, type AISettings, type Chain } from '../api/practice'
import { ApiError } from '../api/client'
import { useOperationNotification } from '../hooks/useOperationNotification'


export function AISettingsPage() {
  const { t } = useTranslation()
  const query = useQuery({queryKey: ['ai-settings'], queryFn: practiceApi.settings})
  const qc = useQueryClient()
  const [draft, setDraft] = useState<AISettings | null>(null)
  const [busy, setBusy] = useState(false)
  const notify = useOperationNotification()
  const [section, setSection] = useState<'text' | 'live' | 'speech'>('text')
  const value = draft ?? query.data

  async function save() {
    if (!value) return
    setBusy(true)
    try {
      const result = await practiceApi.saveSettings(value)
      qc.setQueryData(['ai-settings'], result)
      setDraft(null)
      notify(t('studio.settingsSaved'))
    } catch (e) { notify(t(`studio.errors.${e instanceof ApiError ? e.code : 'provider_unavailable'}`, {defaultValue: t('studio.error')}), 'error') }
    finally { setBusy(false) }
  }
  return <div className="studio-settings">
    <header><p className="notebook-eyebrow">{t('studio.settings')}</p><h1 className="desk-title">{t('studio.aiTitle')}</h1></header>
    {query.isError && <button className="btn-secondary" onClick={() => void query.refetch()}>{t('insights.retry')}</button>}
    {!value ? <p>{t('common.loading')}</p> : <>
      <nav className="ai-sections" aria-label={t('studio.aiTitle')}>{(['text', 'live', 'speech'] as const).map(kind => <button key={kind} aria-pressed={section === kind} onClick={() => setSection(kind)}><span>{t(`studio.chain.${kind}`)}</span><small>{value[kind].models[0].replace('gemini-', 'Gemini ')}</small></button>)}</nav>
      {([section] as const).map(kind => <section className="studio-chain ai-chain-card" key={kind}><h2>{t(`studio.chain.${kind}`)}</h2><p>{t(`studio.chain.${kind}Hint`)}</p>
        <ChainEditor chain={value[kind]} catalog={value.catalog?.[kind] ?? []} onChange={models => setDraft({...value, [kind]: {models, auto_fallback: false}})}/>
      </section>)}
      <div className="studio-actions ai-save-bar"><button className="btn-secondary" disabled={busy || !draft} onClick={() => setDraft(null)}>{t('common.cancel')}</button><button className="btn-primary" disabled={busy || !draft} onClick={() => void save()}>{t('common.save')}</button></div>
    </>}
  </div>
}

function ChainEditor({chain, catalog, onChange}: {chain: Chain; catalog: string[]; onChange: (models: string[]) => void}) {
  const { t } = useTranslation()
  const [choosing, setChoosing] = useState(false)
  const models = [...new Set(catalog)].filter(model => model !== chain.models[0])
  const title = (model: string) => model.replace('gemini-', 'Gemini ').replaceAll('-', ' ')
  return <div className="studio-model-list ai-model-editor">
    {models.length === 0
      ? <div className="ai-primary"><span><small>{t('studio.selectedModel')}</small><strong>{title(chain.models[0])}</strong><code>{chain.models[0]}</code></span></div>
      : <button className="ai-primary" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
        <span><small>{t('studio.selectedModel')}</small><strong>{title(chain.models[0])}</strong><code>{chain.models[0]}</code></span>
        <span>{t('studio.chooseModel')} <span aria-hidden="true">{choosing ? '−' : '+'}</span></span>
      </button>}
    {choosing && <div className="ai-model-picker" onKeyDown={e => { if (e.key === 'Escape') { setChoosing(false); const trigger = e.currentTarget.previousElementSibling; if (trigger instanceof HTMLElement) trigger.focus() } }}>
      <div className="ai-model-options">{models.map(model => <button key={model} aria-pressed={chain.models[0] === model} onClick={() => { onChange([model]); setChoosing(false) }}><strong>{title(model)}</strong><small>{model}</small><span aria-hidden="true">{chain.models[0] === model ? '✓' : '○'}</span></button>)}</div>
    </div>}
  </div>
}
