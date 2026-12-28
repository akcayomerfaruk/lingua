import type { EntrySort, Word } from '../types'
import { LEVELS } from './entryOptions'

// The same order as the server's list, whatever the language of the browser.
const { compare } = new Intl.Collator('und')

/** Puts the exported words in the order of the list. */
export function sortWords(words: Word[], sort: EntrySort): Word[] {
  const byDate = (a: Word, b: Word) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id
  const byName = (a: Word, b: Word) => compare(a.term, b.term) || a.id - b.id
  /** Without a level a word comes last in both directions. */
  const byLevel = (direction: 1 | -1) => (a: Word, b: Word) =>
    Number(!a.level) - Number(!b.level) ||
    (a.level && b.level ? direction * (LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)) : 0) ||
    byName(a, b)
  const orders: Record<EntrySort, (a: Word, b: Word) => number> = {
    created_asc: byDate,
    created_desc: (a, b) => byDate(b, a),
    term_asc: byName,
    term_desc: (a, b) => byName(b, a),
    level_asc: byLevel(1),
    level_desc: byLevel(-1),
  }
  return [...words].sort(orders[sort])
}
