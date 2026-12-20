import type { Label, LearningStatus, Word, WordCounts, WordLevel, WordPage, WordSort } from '../types'
import { isJava } from './backend'
import { api } from './client'
import { javaWordsApi } from './java/words'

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
  /** The version the edit started from; only the Java backend has one. */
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
  // language_id -> anlam metni
  meanings?: Record<number, string>
}

export interface WordSuggestResponse {
  // Kelimenin en yaygin anlamlari (en fazla 5), kullanicinin secmesi icin.
  senses: WordSense[]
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
  sort: WordSort
  due_only?: boolean
  due_on?: string
}

function buildQuery(q?: WordQuery): string {
  if (!q) return ''
  const params = new URLSearchParams()
  if (q.search) params.set('search', q.search)
  if (q.label_id != null) params.append('label_id', String(q.label_id))
  if (q.status) params.append('status', q.status)
  if (q.level) params.append('level', q.level)
  if (q.part_of_speech) params.append('part_of_speech', q.part_of_speech)
  q.label_ids?.forEach((id) => params.append('label_id', String(id)))
  q.statuses?.forEach((status) => params.append('status', status))
  q.levels?.forEach((level) => params.append('level', level))
  q.parts_of_speech?.forEach((position) => params.append('part_of_speech', position))
  const s = params.toString()
  return s ? `?${s}` : ''
}

const pythonWordsApi = {
  list: (languageId: number, query?: WordQuery) =>
    api.get<Word[]>(`/languages/${languageId}/words${buildQuery(query)}`),
  page: (languageId: number, query: WordPageQuery) => {
    const params = new URLSearchParams()
    params.set('page', String(query.page))
    params.set('page_size', String(query.page_size))
    params.set('sort', query.sort)
    if (query.due_only) params.set('due_only', 'true')
    if (query.due_on) params.set('due_on', query.due_on)
    if (query.search) params.set('search', query.search)
    if (query.label_id != null) params.append('label_id', String(query.label_id))
    if (query.status) params.append('status', query.status)
    if (query.level) params.append('level', query.level)
    if (query.part_of_speech) params.append('part_of_speech', query.part_of_speech)
    query.label_ids?.forEach((id) => params.append('label_id', String(id)))
    query.statuses?.forEach((status) => params.append('status', status))
    query.levels?.forEach((level) => params.append('level', level))
    query.parts_of_speech?.forEach((position) => params.append('part_of_speech', position))
    return api.get<WordPage>(`/languages/${languageId}/words/page?${params.toString()}`)
  },
  get: (languageId: number, wordId: number) =>
    api.get<Word>(`/languages/${languageId}/words/${wordId}`),
  counts: (languageId: number) =>
    api.get<WordCounts>(`/languages/${languageId}/words/counts`),
  dueCount: async (languageId: number) => (await api.get<Word[]>(`/languages/${languageId}/words/due`)).length,
  importBatch: (languageId: number, data: WordImportRequest) =>
    api.post<WordImportResult>(`/languages/${languageId}/words/import`,
      {...data, rows: data.rows.map(({replaces, ...row}) => ({...row, replace_word_id: replaces?.id}))}),
  suggest: (languageId: number, term: string) =>
    api.post<WordSuggestResponse>(`/languages/${languageId}/words/suggest`, { term }),
  suggestDetails: (languageId: number, data: WordSuggestDetailsRequest) =>
    api.post<WordSuggestDetailsResponse>(`/languages/${languageId}/words/suggest/details`, data),
  create: (languageId: number, data: WordInput) =>
    api.post<Word & {uid: string}>(`/languages/${languageId}/words`, data),
  update: (languageId: number, wordId: number, data: Partial<WordInput>) =>
    api.patch<Word>(`/languages/${languageId}/words/${wordId}`, data),
  remove: (languageId: number, wordId: number, expectedUid?: string) =>
    api.delete<void>(`/languages/${languageId}/words/${wordId}${expectedUid ? `?expected_uid=${encodeURIComponent(expectedUid)}` : ''}`),
  setStatus: (languageId: number, wordId: number, status: LearningStatus) =>
    api.patch<Word>(`/languages/${languageId}/words/${wordId}/status`, { status }),
  review: (languageId: number, wordId: number, result: 'known' | 'forgot') =>
    api.post<Word>(`/languages/${languageId}/words/${wordId}/review`, { result }),
  addLabel: (languageId: number, wordId: number, labelId: number) =>
    api.post<Word>(`/languages/${languageId}/words/${wordId}/labels/${labelId}`),
  removeLabel: (languageId: number, wordId: number, labelId: number) =>
    api.delete<Word>(`/languages/${languageId}/words/${wordId}/labels/${labelId}`),
}

export type WordsApi = typeof pythonWordsApi
export const wordsApi: WordsApi = isJava ? javaWordsApi : pythonWordsApi
