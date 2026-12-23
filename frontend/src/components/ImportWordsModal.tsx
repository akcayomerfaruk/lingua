import i18n, { SUPPORTED_LANGS } from '../i18n'
import { ImportPreview } from './ImportPreview'
import { downloadCsv, toCsv } from '../lib/csv'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WordImportRow } from '../api/words'
import { useImportWords, useWords } from '../hooks/useWords'
import { translateApiError } from '../lib/apiErrors'
import { LABEL_PALETTE } from './labelColors'
import { Modal } from './Modal'
import { parseWordsCsv, type ParsedWordRow } from '../lib/wordCsvImport'
import { buildWordCsvSchema } from '../lib/wordCsvSchema'
import type { LanguageBrief } from '../types'

type ConflictAction = 'skip' | 'replace'

export function ImportWordsModal({
  courseId,
  nativeLang,
  helperLangs,
  targetLang,
  onClose,
}: {
  courseId: number
  nativeLang: LanguageBrief | null
  helperLangs: LanguageBrief[]
  targetLang: LanguageBrief | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const importWords = useImportWords(courseId)
  // Filtrelerden bagimsiz, tam liste -- cakisma tespiti icin.
  const existingQuery = useWords(courseId)
  const allWords = existingQuery.data
  const existingWords = useMemo(() => allWords ?? [], [allWords])

  const fileRevision = useRef(0)
  const [reading, setReading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [labelName, setLabelName] = useState('')
  const [parsed, setParsed] = useState<{
    rows: ParsedWordRow[]
    errors: { row: number; message: string }[]
  } | null>(null)
  const [fatalError, setFatalError] = useState<string | null>(null)
  const [conflictActions, setConflictActions] = useState<Record<number, ConflictAction>>({})
  const [result, setResult] = useState<{
    created: number
    replaced: number
    errors: { row: number; message: string }[]
  } | null>(null)

  const schema = useMemo(
    () => buildWordCsvSchema(t, nativeLang, helperLangs, targetLang),
    [t, nativeLang, helperLangs, targetLang],
  )
  const existingByTerm = useMemo(() => {
    const map = new Map<string, typeof existingWords>()
    for (const word of existingWords) {
      const key = word.term.trim().toLowerCase()
      map.set(key, [...(map.get(key) ?? []), word])
    }
    return map
  }, [existingWords])

  async function handleFile(file: File) {
    const revision = ++fileRevision.current
    setReading(true)
    setParsed(null)
    setFatalError(null)
    setResult(null)
    setConflictActions({})
    setLabelName(file.name.replace(/\.(csv|txt)$/i, ''))
    try {
      const [text] = await Promise.all([file.text(), i18n.loadLanguages([...SUPPORTED_LANGS])])
      if (revision !== fileRevision.current) return
      const response = parseWordsCsv(
        text,
        buildWordCsvSchema(t, nativeLang, helperLangs, targetLang),
        t,
      )
      if (response.fatalError) setFatalError(response.fatalError)
      else setParsed({ rows: response.rows, errors: response.errors })
    } catch {
      if (revision === fileRevision.current) setFatalError(t('library.importReadError'))
    } finally {
      if (revision === fileRevision.current) setReading(false)
    }
  }
  const ambiguous = (term: string) =>
    (existingByTerm.get(term.trim().toLowerCase())?.length ?? 0) > 1

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  const conflicts = useMemo(
    () => (parsed?.rows ?? []).filter((r) => existingByTerm.has(r.data.term.trim().toLowerCase())),
    [parsed, existingByTerm],
  )
  const newRows = useMemo(
    () => (parsed?.rows ?? []).filter((r) => !existingByTerm.has(r.data.term.trim().toLowerCase())),
    [parsed, existingByTerm],
  )

  function actionFor(row: number): ConflictAction {
    return conflictActions[row] ?? 'skip'
  }
  function setAllConflicts(action: ConflictAction) {
    const next: Record<number, ConflictAction> = {}
    for (const c of conflicts) next[c.row] = ambiguous(c.data.term) ? 'skip' : action
    setConflictActions(next)
  }

  function confirm() {
    const rows: WordImportRow[] = []
    for (const r of newRows) {
      rows.push({ ...r.data, action: 'create' })
    }
    for (const c of conflicts) {
      if (actionFor(c.row) !== 'replace' || ambiguous(c.data.term)) continue
      const existing = existingByTerm.get(c.data.term.trim().toLowerCase())![0]
      rows.push({ ...c.data, action: 'replace', replaces: existing })
    }
    const trimmedLabel = labelName.trim()
    importWords.mutate(
      {
        rows,
        label_name: trimmedLabel || undefined,
        label_color: trimmedLabel ? LABEL_PALETTE[0] : undefined,
      },
      {
        onSuccess: (res) =>
          setResult({ created: res.created, replaced: res.replaced, errors: res.errors }),
      },
    )
  }

  const replaceCount = conflicts.filter(
    (c) => actionFor(c.row) === 'replace' && !ambiguous(c.data.term),
  ).length
  const skipCount = conflicts.length - replaceCount

  return (
    <Modal
      title={t('words.importTitle')}
      onClose={onClose}
      busy={importWords.isPending}
      className="library-modal"
      maxWidth="max-w-2xl"
    >
      <p className="mb-4 text-xs leading-6 text-slate-500">{t('library.wordCsvHint')}</p>
      <button
        type="button"
        className="btn-ghost mb-4"
        disabled={importWords.isPending || reading}
        onClick={() =>
          downloadCsv(
            'lingua-words-template.csv',
            toCsv([schema.headers, schema.headers.map(() => '')]),
          )
        }
      >
        {t('library.template')}
      </button>
      <fieldset disabled={importWords.isPending} className="min-w-0">
        {result ? (
          <div className="space-y-4">
            <p className="text-slate-700">
              {t('words.importSuccess', { created: result.created, replaced: result.replaced })}
            </p>
            {result.errors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
                {result.errors.map((e, i) => (
                  <li key={i}>
                    {t('words.importRowError', {
                      row: e.row,
                      message: translateApiError(t, e.message),
                    })}
                  </li>
                ))}
              </ul>
            )}
            <button onClick={onClose} className="btn-primary w-full">
              {t('common.close')}
            </button>
          </div>
        ) : !parsed ? (
          <div className="space-y-4">
            <p className="field-label">{t('words.importChooseFile')}</p>{' '}
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleFile(file)
                e.target.value = ''
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`group flex min-h-40 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center outline-none transition focus-visible:border-sage-400 focus-visible:ring-4 focus-visible:ring-sage-500/10 ${
                dragOver
                  ? 'border-sage-400 bg-sage-50/80 shadow-inner'
                  : 'border-slate-200 bg-slate-50/60 hover:border-sage-300 hover:bg-sage-50/50'
              }`}
            >
              <span className="text-sage-600">
                <ImportFileIcon />
              </span>
              <span className="text-sm leading-6 text-slate-600">{t('words.importDropHint')}</span>
            </button>
            {reading && <p role="status">{t('common.loading')}</p>}
            {fatalError && (
              <p role="alert" className="text-sm text-red-500">
                {fatalError}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <label className="block">
              <span className="field-label">{t('words.importLabelName')}</span>
              <input
                value={labelName}
                onChange={(e) => setLabelName(e.target.value)}
                className="input"
              />
            </label>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              <p>{t('words.importSummaryNew', { n: newRows.length })}</p>
              {conflicts.length > 0 && (
                <p>{t('words.importSummaryConflicts', { n: conflicts.length })}</p>
              )}
              {parsed.errors.length > 0 && (
                <p>{t('words.importSummarySkippedRows', { n: parsed.errors.length })}</p>
              )}
            </div>

            {parsed.errors.length > 0 && (
              <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
                {parsed.errors.map((e, i) => (
                  <li key={i}>{t('words.importRowError', { row: e.row, message: e.message })}</li>
                ))}
              </ul>
            )}

            <ImportPreview
              rows={parsed.rows.map((row) => ({
                title: row.data.term,
                fields: [
                  ...schema.meaningLangs.map((lang) => ({
                    label: schema.headers[6 + schema.meaningLangs.indexOf(lang)],
                    value:
                      row.data.meanings?.find((meaning) => meaning.language_id === lang.id)
                        ?.value ?? '',
                  })),
                  ...(
                    [
                      'part_of_speech',
                      'level',
                      'phonetic',
                      'phonetic_native',
                      'pronunciation_note_native',
                      'definition_target',
                      'synonyms',
                      'antonyms',
                      'word_family',
                      'example_sentence',
                      'example_translation',
                    ] as const
                  ).flatMap((key, index) =>
                    row.data[key]
                      ? [
                          {
                            label:
                              schema.headers[
                                [
                                  1,
                                  2,
                                  3,
                                  4,
                                  5,
                                  schema.headers.length - 6,
                                  schema.headers.length - 5,
                                  schema.headers.length - 4,
                                  schema.headers.length - 3,
                                  schema.headers.length - 2,
                                  schema.headers.length - 1,
                                ][index]
                              ],
                            value: row.data[key]!,
                          },
                        ]
                      : [],
                  ),
                ],
              }))}
            />
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setParsed(null)
                setFatalError(null)
              }}
            >
              {t('library.changeFile')}
            </button>
            {conflicts.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="field-label mb-0">{t('words.importConflicts')}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setAllConflicts('skip')}
                      className="btn-ghost px-2 py-1 text-xs"
                    >
                      {t('words.importSkipAll')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllConflicts('replace')}
                      className="btn-ghost px-2 py-1 text-xs"
                    >
                      {t('words.importReplaceAll')}
                    </button>
                  </div>
                </div>
                <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200">
                  {conflicts.map((c) => (
                    <li
                      key={c.row}
                      className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-sm last:border-b-0"
                    >
                      <span className="min-w-0 text-slate-800">
                        {c.data.term}
                        {ambiguous(c.data.term) && (
                          <span className="block text-xs text-slate-500">
                            {t('library.ambiguousTerm')}
                          </span>
                        )}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => setConflictActions((a) => ({ ...a, [c.row]: 'skip' }))}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                            actionFor(c.row) === 'skip'
                              ? 'bg-slate-700 text-white'
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {t('words.importSkip')}
                        </button>
                        <button
                          type="button"
                          disabled={ambiguous(c.data.term)}
                          onClick={() => setConflictActions((a) => ({ ...a, [c.row]: 'replace' }))}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                            actionFor(c.row) === 'replace'
                              ? 'bg-sage-600 text-white'
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {t('words.importReplace')}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {existingQuery.isPending && <p role="status">{t('library.updating')}</p>}
            {existingQuery.isError && (
              <p role="alert">
                {t('desk.loadError')}{' '}
                <button type="button" onClick={() => void existingQuery.refetch()}>
                  {t('insights.retry')}
                </button>
              </p>
            )}
            {importWords.error != null && (
              <p className="text-sm text-red-500">{translateApiError(t, importWords.error)}</p>
            )}

            <button
              onClick={confirm}
              disabled={
                importWords.isPending ||
                existingQuery.isPending ||
                existingQuery.isError ||
                (newRows.length === 0 && replaceCount === 0)
              }
              className="btn-primary w-full"
            >
              {t('words.importConfirm', { n: newRows.length + replaceCount })}
            </button>
            {skipCount > 0 && (
              <p className="text-center text-xs text-slate-400">
                {t('words.importSummarySkippedConflicts', { n: skipCount })}
              </p>
            )}
          </div>
        )}
      </fieldset>
    </Modal>
  )
}

function ImportFileIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className="h-6 w-6"
      aria-hidden="true"
    >
      <path d="M12 3v11m0 0 4-4m-4 4-4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 14.5v3A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5v-3" strokeLinecap="round" />
    </svg>
  )
}
