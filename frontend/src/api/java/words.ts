import type { WordCounts, WordListItem, WordPage } from '../../types'
import { PARTS_OF_SPEECH } from '../../lib/wordOptions'
import { api } from '../client'
import type { WordImportResult, WordInput, WordQuery, WordsApi, WordSuggestDetailsResponse } from '../words'
import { languageCode, languageId, notAvailable, toLabel, toWord, type JavaLabel, type JavaPage, type JavaWord } from './mapping'

const path = (courseId: number) => `/api/notebooks/${courseId}/words`

const TEXT_FIELDS = [
  'phonetic', 'phonetic_native', 'pronunciation_note_native', 'definition_target',
  'example_sentence', 'example_translation', 'synonyms', 'antonyms', 'word_family',
] as const

type JavaListItem = Omit<WordListItem, 'labels'> & { labels: JavaLabel[] }

/** The Java backend always takes the whole word. */
function wordBody(word: WordInput) {
  return {
    term: word.term,
    lexical_kind: word.lexical_kind ?? 'word',
    part_of_speech: word.part_of_speech ?? null,
    level: word.level ?? null,
    ...Object.fromEntries(TEXT_FIELDS.map(field => [field, word[field] ?? null])),
    meanings: Object.fromEntries((word.meanings ?? []).filter(meaning => meaning.value)
      .map(meaning => [languageCode(meaning.language_id), meaning.value])),
    label_ids: word.label_ids ?? [],
    version: word.version,
  }
}

function filterParams(query: WordQuery = {}): URLSearchParams {
  const params = new URLSearchParams()
  if (query.search) params.set('search', query.search)
  const add = (name: string, values: (string | number | undefined)[]) =>
    values.forEach(value => {if (value != null) params.append(name, String(value))})
  add('label_id', [query.label_id, ...query.label_ids ?? []])
  add('status', [query.status, ...query.statuses ?? []])
  add('level', [query.level, ...query.levels ?? []])
  add('part_of_speech', [query.part_of_speech, ...query.parts_of_speech ?? []])
  return params
}

async function page(courseId: number, params: URLSearchParams): Promise<WordPage> {
  const result = await api.get<JavaPage<JavaListItem>>(`${path(courseId)}?${params}`)
  return {
    ...result, page_size: result.page_size as WordPage['page_size'],
    items: result.items.map(item => ({...item, labels: item.labels.map(label => toLabel(courseId, label))})),
  }
}

async function matchingIds(courseId: number, params: URLSearchParams): Promise<Set<number>> {
  const ids = new Set<number>()
  params.set('page_size', '100')
  let number = 1, pages: number
  do {
    params.set('page', String(number))
    const result = await page(courseId, params)
    result.items.forEach(item => ids.add(item.id))
    pages = result.total_pages
  } while (number++ < pages)
  return ids
}

export const javaWordsApi: WordsApi = {
  /** The export holds every word in full; the list applies the filters. */
  list: async (courseId, query) => {
    const filters = filterParams(query)
    const [words, ids] = await Promise.all([
      api.get<JavaWord[]>(`${path(courseId)}/export`),
      filters.size ? matchingIds(courseId, filters) : undefined,
    ])
    return words.filter(word => !ids || ids.has(word.id)).map(word => toWord(courseId, word))
  },
  page: (courseId, query) => {
    const params = filterParams(query)
    params.set('page', String(query.page))
    params.set('page_size', String(query.page_size))
    params.set('sort', query.sort)
    if (query.due_only) params.set('due', 'true')
    return page(courseId, params)
  },
  get: async (courseId, wordId) => toWord(courseId, await api.get<JavaWord>(`${path(courseId)}/${wordId}`)),
  counts: courseId => api.get<WordCounts>(`${path(courseId)}/counts`),
  dueCount: async courseId =>
    (await page(courseId, new URLSearchParams({due: 'true', page_size: '1'}))).total,
  importBatch: async (courseId, {rows, label_name, label_color}) => {
    // An unknown word type would make the server refuse the whole file, so such rows stay here.
    const knownType = ({part_of_speech: type}: WordInput) => !type || (PARTS_OF_SPEECH as readonly string[]).includes(type)
    const sent = rows.map((row, index) => ({row, number: index + 1})).filter(({row}) => knownType(row))
    const result = await api.post<WordImportResult>(`${path(courseId)}/import`, {
      rows: sent.map(({row}) => ({
        action: row.action, replace_word_id: row.replaces?.id,
        word: wordBody({...row, version: row.replaces?.version, lexical_kind: row.replaces?.lexical_kind}),
      })),
      label_name, label_color,
    })
    return {
      ...result,
      errors: [
        ...result.errors.map(error => ({...error, row: sent[error.row - 1].number})),
        ...rows.flatMap((row, index) => knownType(row) ? [] : [{row: index + 1, message: 'Unknown word type'}]),
      ].sort((a, b) => a.row - b.row),
    }
  },
  create: async (courseId, data) => toWord(courseId, await api.post<JavaWord>(path(courseId), wordBody(data))),
  update: async (courseId, wordId, data) => {
    const current = toWord(courseId, await api.get<JavaWord>(`${path(courseId)}/${wordId}`))
    // The version the form was opened with wins, so an edit made elsewhere is not overwritten.
    const changed = {...current, label_ids: current.labels.map(label => label.id), ...data, version: data.version ?? current.version}
    return toWord(courseId, await api.put<JavaWord>(`${path(courseId)}/${wordId}`, wordBody(changed)))
  },
  remove: (courseId, wordId) => api.delete<void>(`${path(courseId)}/${wordId}`),
  setStatus: async (courseId, wordId, status) =>
    toWord(courseId, await api.put<JavaWord>(`${path(courseId)}/${wordId}/status`, {status})),
  addLabel: async (courseId, wordId, labelId) =>
    toWord(courseId, await api.put<JavaWord>(`${path(courseId)}/${wordId}/labels/${labelId}`)),
  removeLabel: async (courseId, wordId, labelId) =>
    toWord(courseId, await api.delete<JavaWord>(`${path(courseId)}/${wordId}/labels/${labelId}`)),
  /** The server keys meanings by language code, the form by number. */
  suggest: async (courseId, term) => {
    const result = await api.post<{senses: {part_of_speech: string | null; meanings: Record<string, string>}[]; model: string; source: string}>(
      `${path(courseId)}/suggest`, {term})
    return {...result, senses: result.senses.map(sense => ({
      part_of_speech: sense.part_of_speech,
      meanings: Object.fromEntries(Object.entries(sense.meanings).map(([code, text]) => [languageId(code), text])),
    }))}
  },
  suggestDetails: (courseId, data) => api.post<WordSuggestDetailsResponse>(`${path(courseId)}/suggest/details`, data),
  review: notAvailable,
}
