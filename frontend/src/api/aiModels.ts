import { api } from './client'
import type { AISettings } from './practice'

export interface AiModels {
  /** Used when a request names no model. */
  current?: string
  models: string[]
}

/** The models a lesson request may name instead of the usual one. */
export async function readAiModels(): Promise<AiModels> {
  const { selected_model, models } = await loadModels()
  return { current: selected_model, models }
}

interface ServerAiModels {
  default_model: string
  selected_model: string
  models: string[]
  selected_speech_model: string
  speech_models: string[]
  selected_live_model: string
  live_models: string[]
}

const loadModels = () => api.get<ServerAiModels>('/api/ai/models')

function toSettings({
  selected_model,
  models,
  selected_speech_model,
  speech_models,
  selected_live_model,
  live_models,
}: ServerAiModels): AISettings {
  const only = (model: string) => ({ models: [model], auto_fallback: false })
  return {
    text: only(selected_model),
    live: only(selected_live_model),
    speech: only(selected_speech_model),
    key_configured: true,
    catalog: { text: models, live: live_models, speech: speech_models },
  }
}

/** Sends only what was changed: an untouched model keeps following the default. */
async function saveModels({ text, speech, live }: AISettings): Promise<AISettings> {
  let saved = await loadModels()
  if (saved.selected_model !== text.models[0]) {
    saved = await api.put<ServerAiModels>('/api/ai/models/selected', { model: text.models[0] })
  }
  if (saved.selected_speech_model !== speech.models[0]) {
    saved = await api.put<ServerAiModels>('/api/ai/models/selected-speech', {
      model: speech.models[0],
    })
  }
  if (saved.selected_live_model !== live.models[0]) {
    saved = await api.put<ServerAiModels>('/api/ai/models/selected-live', { model: live.models[0] })
  }
  return toSettings(saved)
}

/** The model sections the Settings page offers. */
export const aiSections = ['text', 'live', 'speech'] as const

export const aiSettingsApi = {
  read: async (): Promise<AISettings> => toSettings(await loadModels()),
  save: saveModels,
}
