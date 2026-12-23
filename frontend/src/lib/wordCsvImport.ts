import type { TFunction } from 'i18next'

import type { WordInput } from '../api/words'
import { SUPPORTED_LANGS } from '../i18n'
import { parseCsv } from './csv'
import type { WordCsvSchema } from './wordCsvSchema'
import type { WordLevel } from '../types'

const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'article',
  'numeral',
] as const
const WORD_LEVELS = new Set<WordLevel>(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])

// LLM ciktilarindaki suslemeleri temizler: "Verb (Fiil)" -> "Verb", "Preposition / Adverb (...)" -> "Preposition".
function cleanPosText(raw: string): string {
  const noParens = raw.replace(/\s*\([^)]*\)\s*$/, '').trim()
  const firstSegment = noParens.split('/')[0]
  return firstSegment.trim().toLowerCase()
}

export interface ParsedWordRow {
  row: number // 1-tabanli, baslik haric veri satiri sirasi (hata mesajlarinda kullanilir)
  data: WordInput
}

export interface ParseWordsCsvResult {
  rows: ParsedWordRow[]
  errors: { row: number; message: string }[]
  fatalError?: string
}

export function parseWordsCsv(
  text: string,
  schema: WordCsvSchema,
  t: TFunction,
): ParseWordsCsvResult {
  const table = parseCsv(text)
  if (table.length === 0) {
    return { rows: [], errors: [], fatalError: t('words.importErrorEmpty') }
  }

  const [header, ...dataRows] = table
  const normalize = (value: string) => value.trim().normalize('NFKC').toLowerCase()
  const fields = header.map((cell) =>
    schema.aliases.flatMap((aliases, index) =>
      aliases.some((alias) => normalize(alias) === normalize(cell)) ? [index] : [],
    ),
  )
  const indices = fields.map((matches) => (matches.length === 1 ? matches[0] : -1))
  if (
    header.length !== schema.headers.length ||
    indices.includes(-1) ||
    new Set(indices).size !== schema.headers.length
  ) {
    return { rows: [], errors: [], fatalError: t('library.importHeaderError') }
  }
  const sourceColumns = schema.headers.map((_, index) => indices.indexOf(index))

  // Cevrilmis tur etiketi -> backend'in bekledigi ham anahtar (orn. "İsim" -> "noun").
  // Aktif arayuz dili ne olursa olsun, dosya hangi dilde yazilmis olursa olsun eslessin diye
  // TUM desteklenen dillerin cevirileri taranir (i18next 'lng' override'i ile).
  const posReverse = new Map<string, string>()
  for (const key of PARTS_OF_SPEECH) {
    posReverse.set(key, key)
    for (const lang of SUPPORTED_LANGS) {
      posReverse.set(t(`words.partsOfSpeech.${key}`, { lng: lang }).trim().toLowerCase(), key)
    }
  }

  const nativeLang = schema.meaningLangs[0]
  const courseHelperLangs = schema.meaningLangs.slice(1)

  const rows: ParsedWordRow[] = []
  const errors: { row: number; message: string }[] = []

  for (let i = 0; i < dataRows.length; i++) {
    const source = dataRows[i]
    const cells = sourceColumns.map((index) => source[index] ?? '')
    const rowNum = i + 1
    if (cells.every((c) => c.trim() === '')) continue // tamamen bos satir: sessizce atla

    if (source.length !== header.length) {
      // Muhtemelen sadece bos kalan sondaki hucreler kaldirilmis (virgul eksik): tum dosyayi
      // iptal etmek yerine sadece bu satiri atla, digerlerini islemeye devam et.
      errors.push({ row: rowNum, message: t('words.importErrorTooFewColumns') })
      continue
    }

    const term = (cells[0] ?? '').trim()
    if (!term) {
      errors.push({ row: rowNum, message: t('words.importErrorBlankTerm') })
      continue
    }

    const data: WordInput = { term, meanings: [] }

    const pos = (cells[1] ?? '').trim()
    if (pos) data.part_of_speech = posReverse.get(cleanPosText(pos)) ?? pos

    const level = (cells[2] ?? '').trim().toUpperCase()
    if (WORD_LEVELS.has(level as WordLevel)) data.level = level as WordLevel

    const phonetic = (cells[3] ?? '').trim()
    if (phonetic) data.phonetic = phonetic

    const phoneticNative = (cells[4] ?? '').trim()
    if (phoneticNative) data.phonetic_native = phoneticNative

    const pronunciationNote = (cells[5] ?? '').trim()
    if (pronunciationNote) data.pronunciation_note_native = pronunciationNote

    const nativeMeaning = (cells[6] ?? '').trim()
    if (nativeMeaning && nativeLang) {
      data.meanings!.push({ language_id: nativeLang.id, value: nativeMeaning })
    }

    // Header matching above maps every meaning to the selected course language.
    const fileHelperCols = schema.meaningLangs.length - 1
    const helperColsToRead = Math.min(fileHelperCols, courseHelperLangs.length)
    for (let j = 0; j < helperColsToRead; j++) {
      const raw = (cells[7 + j] ?? '').trim()
      if (raw) data.meanings!.push({ language_id: courseHelperLangs[j].id, value: raw })
    }

    const tailStart = cells.length - 6
    const definition = (cells[tailStart] ?? '').trim()
    if (definition) data.definition_target = definition
    const synonyms = (cells[tailStart + 1] ?? '').trim()
    if (synonyms) data.synonyms = synonyms
    const antonyms = (cells[tailStart + 2] ?? '').trim()
    if (antonyms) data.antonyms = antonyms
    const wordFamily = (cells[tailStart + 3] ?? '').trim()
    if (wordFamily) data.word_family = wordFamily
    const example = (cells[tailStart + 4] ?? '').trim()
    if (example) data.example_sentence = example
    const translation = (cells[tailStart + 5] ?? '').trim()
    if (translation) data.example_translation = translation

    rows.push({ row: rowNum, data })
  }

  return { rows, errors }
}
