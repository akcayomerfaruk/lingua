import type { Word } from '../types'
export function orderMeanings(word: Word, meaningOrder: number[]): string[] {
  const byId = new Map(word.meanings.map((m) => [m.language_id, m.value]))
  return meaningOrder
    .map((id) => byId.get(id))
    .filter((v): v is string => !!v && v.trim().length > 0)
}
