import { isJava } from './backend'
import { api } from './client'
import { practiceApi } from './practice'

export interface AiModels {
  /** Used when a request names no model. */
  current?: string
  models: string[]
}

/** The models a lesson request may name instead of the usual one. */
export async function readAiModels(): Promise<AiModels> {
  if (isJava) {
    const {default_model, models} = await api.get<{default_model: string; models: string[]}>('/api/ai/models')
    return {current: default_model, models}
  }
  const settings = await practiceApi.settings()
  return {current: settings.text.models[0], models: settings.catalog?.text ?? []}
}
