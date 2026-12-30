import { PARTS_OF_SPEECH } from '../lib/entryOptions'
import type {
  Label,
  LearningStatus,
  Word,
  WordCounts,
  WordLevel,
  WordListItem,
  WordPage,
  EntrySort,
} from '../types'
import { api } from './client'
import {
  languageCode,
  languageId,
  toLabel,
  toWord,
  type ServerLabel,
  type ServerPage,
  type ServerWord,
} from './mapping'

export interface WordMeaningInput {
  language_id: number
  value: string | null
}

export interface WordInput {
  term: string
  phonetic?: string | null
  phonetic_native?: string | null
  pronunciation_note_native?: string | null
  part_of_speech?: string | null
  level?: WordLevel | null
  definition_target?: string | null
  example_sentence?: string | null
  example_translation?: string | null
  synonyms?: string | null
  antonyms?: string | null
  word_family?: string | null
  meanings?: WordMeaningInput[]
  label_ids?: number[]
  lexical_kind?: Word['lexical_kind']
  /** The version the edit started from. */
  version?: number
}

export interface WordImportRow extends WordInput {
  action: 'create' | 'replace'
  replaces?: Word
}

export interface WordImportRequest {
  rows: WordImportRow[]
  label_name?: string
  label_color?: string
}

export interface WordImportRowError {
  row: number
  code: string
  message: string
}

export interface WordImportResult {
  created: number
  replaced: number
  errors: WordImportRowError[]
  label: Label | null
}

export interface WordSense {
  part_of_speech?: string | null
  /** By language id. */
  meanings?: Record<number, string>
}

export interface WordSuggestResponse {
  /** The most common meanings, five at most, for the user to choose from. */
  senses: WordSense[]
  /** The right spelling of a misspelled word; the senses are then its own. */
  corrected_term?: string | null
  model?: string | null
  source?: 'gemini' | 'cache' | string | null
}

export interface WordSuggestDetailsRequest {
  term: string
  part_of_speech?: string | null
  meaning: string
}

export interface WordSuggestDetailsResponse {
  part_of_speech?: string | null
  phonetic?: string | null
  phonetic_native?: string | null
  pronunciation_note_native?: string | null
  level?: WordLevel | null
  definition_target?: string | null
  example_sentence?: string | null
  example_translation?: string | null
  synonyms?: string | null
  antonyms?: string | null
  word_family?: string | null
  model?: string | null
  source?: 'gemini' | 'cache' | string | null
}

export interface WordQuery {
  search?: string
  label_id?: number
  status?: LearningStatus
  level?: WordLevel
  part_of_speech?: string
  label_ids?: number[]
  statuses?: LearningStatus[]
  levels?: WordLevel[]
  parts_of_speech?: string[]
}

export interface WordPageQuery extends WordQuery {
  page: number
  page_size: 5 | 10 | 25 | 50 | 100
  sort: EntrySort
  due_only?: boolean
}

const path = (courseId: number) => `/api/notebooks/${courseId}/words`

/** The free text of a word beside its name and meanings. */
export const WORD_TEXT_FIELDS = [
  'phonetic',
  'phonetic_native',
  'pronunciation_note_native',
  'definition_target',
  'example_sentence',
  'example_translation',
  'synonyms',
  'antonyms',
  'word_family',
] as const

type ServerListItem = Omit<WordListItem, 'labels'> & { labels: ServerLabel[] }

/** The server always takes the whole word. */
function wordBody(word: WordInput) {
  return {
    term: word.term,
    lexical_kind: word.lexical_kind ?? 'word',
    part_of_speech: word.part_of_speech ?? null,
    level: word.level ?? null,
    ...Object.fromEntries(WORD_TEXT_FIELDS.map((field) => [field, word[field] ?? null])),
    meanings: Object.fromEntries(
      (word.meanings ?? [])
        .filter((meaning) => meaning.value)
        .map((meaning) => [languageCode(meaning.language_id), meaning.value]),
    ),
    label_ids: word.label_ids ?? [],
    version: word.version,
  }
}

function filterParams(query: WordQuery = {}): URLSearchParams {
  const params = new URLSearchParams()
  if (query.search) params.set('search', query.search)
  const add = (name: string, values: (string | number | undefined)[]) =>
    values.forEach((value) => {
      if (value != null) params.append(name, String(value))
    })
  add('label_id', [query.label_id, ...(query.label_ids ?? [])])
  add('status', [query.status, ...(query.statuses ?? [])])
  add('level', [query.level, ...(query.levels ?? [])])
  add('part_of_speech', [query.part_of_speech, ...(query.parts_of_speech ?? [])])
  return params
}

async function page(courseId: number, params: URLSearchParams): Promise<WordPage> {
  const result = await api.get<ServerPage<ServerListItem>>(`${path(courseId)}?${params}`)
  return {
    ...result,
    page_size: result.page_size as WordPage['page_size'],
    items: result.items.map((item) => ({
      ...item,
      labels: item.labels.map((label) => toLabel(courseId, label)),
    })),
  }
}

async function matchingIds(courseId: number, params: URLSearchParams): Promise<Set<number>> {
  const ids = new Set<number>()
  params.set('page_size', '100')
  let number = 1,
    pages: number
  do {
    params.set('page', String(number))
    const result = await page(courseId, params)
    result.items.forEach((item) => ids.add(item.id))
    pages = result.total_pages
  } while (number++ < pages)
  return ids
}

export const wordsApi = {
  /** The export holds every word in full; the list applies the filters. */
  list: async (courseId: number, query?: WordQuery) => {
    const filters = filterParams(query)
    const [words, ids] = await Promise.all([
      api.get<ServerWord[]>(`${path(courseId)}/export`),
      filters.size ? matchingIds(courseId, filters) : undefined,
    ])
    return words.filter((word) => !ids || ids.has(word.id)).map((word) => toWord(courseId, word))
  },
  page: (courseId: number, query: WordPageQuery) => {
    const params = filterParams(query)
    params.set('page', String(query.page))
    params.set('page_size', String(query.page_size))
    params.set('sort', query.sort)
    if (query.due_only) params.set('due', 'true')
    return page(courseId, params)
  },
  get: async (courseId: number, wordId: number) =>
    toWord(courseId, await api.get<ServerWord>(`${path(courseId)}/${wordId}`)),
  counts: (courseId: number) => api.get<WordCounts>(`${path(courseId)}/counts`),
  dueCount: async (courseId: number) =>
    (await page(courseId, new URLSearchParams({ due: 'true', page_size: '1' }))).total,
  importBatch: async (courseId: number, { rows, label_name, label_color }: WordImportRequest) => {
    // An unknown word type would make the server refuse the whole file, so such rows stay here.
    const knownType = ({ part_of_speech: type }: WordInput) =>
      !type || (PARTS_OF_SPEECH as readonly string[]).includes(type)
    const sent = rows
      .map((row, index) => ({ row, number: index + 1 }))
      .filter(({ row }) => knownType(row))
    const result = await api.post<WordImportResult>(`${path(courseId)}/import`, {
      rows: sent.map(({ row }) => ({
        action: row.action,
        replace_word_id: row.replaces?.id,
        word: wordBody({
          ...row,
          version: row.replaces?.version,
          lexical_kind: row.replaces?.lexical_kind,
        }),
      })),
      label_name,
      label_color,
    })
    return {
      ...result,
      errors: [
        ...result.errors.map((error) => ({ ...error, row: sent[error.row - 1].number })),
        ...rows.flatMap((row, index) =>
          knownType(row)
            ? []
            : [{ row: index + 1, code: 'unknown_word_type', message: 'Unknown word type' }],
        ),
      ].sort((a, b) => a.row - b.row),
    }
  },
  create: async (courseId: number, data: WordInput) =>
    toWord(courseId, await api.post<ServerWord>(path(courseId), wordBody(data))),
  update: async (courseId: number, wordId: number, data: Partial<WordInput>) => {
    const current = toWord(courseId, await api.get<ServerWord>(`${path(courseId)}/${wordId}`))
    // The version the form was opened with wins, so an edit made elsewhere is not overwritten.
    const changed = {
      ...current,
      label_ids: current.labels.map((label) => label.id),
      ...data,
      version: data.version ?? current.version,
    }
    return toWord(
      courseId,
      await api.put<ServerWord>(`${path(courseId)}/${wordId}`, wordBody(changed)),
    )
  },
  remove: (courseId: number, wordId: number) => api.delete<void>(`${path(courseId)}/${wordId}`),
  setStatus: async (courseId: number, wordId: number, status: LearningStatus) =>
    toWord(courseId, await api.put<ServerWord>(`${path(courseId)}/${wordId}/status`, { status })),
  /** The server keys meanings by language code, the form by number. */
  suggest: async (courseId: number, term: string): Promise<WordSuggestResponse> => {
    const result = await api.post<{
      senses: { part_of_speech: string | null; meanings: Record<string, string> }[]
      corrected_term?: string | null
      model: string
      source: string
    }>(`${path(courseId)}/suggest`, { term })
    return {
      ...result,
      senses: result.senses.map((sense) => ({
        part_of_speech: sense.part_of_speech,
        meanings: Object.fromEntries(
          Object.entries(sense.meanings).map(([code, text]) => [languageId(code), text]),
        ),
      })),
    }
  },
  suggestDetails: (courseId: number, data: WordSuggestDetailsRequest) =>
    api.post<WordSuggestDetailsResponse>(`${path(courseId)}/suggest/details`, data),
}
