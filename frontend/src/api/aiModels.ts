import { isJava } from './backend'
import { api } from './client'
import { practiceApi, type AISettings } from './practice'

export interface AiModels {
  /** Used when a request names no model. */
  current?: string
  models: string[]
}

/** The models a lesson request may name instead of the usual one. */
export async function readAiModels(): Promise<AiModels> {
  if (isJava) {
    const {selected_model, models} = await javaAiModels()
    return {current: selected_model, models}
  }
  const settings = await practiceApi.settings()
  return {current: settings.text.models[0], models: settings.catalog?.text ?? []}
}

interface JavaAiModels { default_model: string; selected_model: string; models: string[] }

const javaAiModels = () => api.get<JavaAiModels>('/api/ai/models')

/** The Java backend has only the text model so far; live speech and voices come with their areas. */
function toSettings({selected_model, models}: JavaAiModels): AISettings {
  const none = {models: [], auto_fallback: false}
  return {text: {models: [selected_model], auto_fallback: false}, live: none, speech: none, key_configured: true,
    catalog: {text: models, live: [], speech: []}}
}

/** The model sections the Settings page offers. */
export const aiSections = isJava ? ['text'] as const : ['text', 'live', 'speech'] as const

export const aiSettingsApi = {
  read: async (): Promise<AISettings> => isJava ? toSettings(await javaAiModels()) : practiceApi.settings(),
  save: async (value: AISettings): Promise<AISettings> => isJava
    ? toSettings(await api.put<JavaAiModels>('/api/ai/models/selected', {model: value.text.models[0]}))
    : practiceApi.saveSettings(value),
}
