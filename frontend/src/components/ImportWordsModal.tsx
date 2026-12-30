import i18n, { SUPPORTED_LANGS } from '../i18n'
import { ImportDialog } from './ImportDialog'
import { downloadCsv, toCsv } from '../lib/csv'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WordImportRow } from '../api/words'
import { useImportWords, useWords } from '../hooks/useWords'
import { errorText } from '../lib/apiErrors'
import { LABEL_PALETTE } from './labelColors'
import { parseWordsCsv, type ParsedWordRow } from '../lib/wordCsvImport'
import { buildWordCsvSchema } from '../lib/wordCsvSchema'
import type { LanguageBrief } from '../types'
import { ErrorNotice } from './ErrorNotice'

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
  // Every word, whatever the page is filtered by, to find those already there.
  const existingQuery = useWords(courseId)
  const allWords = existingQuery.data
  const existingWords = useMemo(() => allWords ?? [], [allWords])

  const fileRevision = useRef(0)
  const [reading, setReading] = useState(false)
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
    <ImportDialog
      title={t('words.importTitle')}
      hint={t('library.wordCsvHint')}
      busy={importWords.isPending}
      reading={reading}
      error={fatalError}
      rows={
        parsed &&
        parsed.rows.map((row) => ({
          title: row.data.term,
          fields: [
            ...schema.meaningLangs.map((lang) => ({
              label: schema.headers[6 + schema.meaningLangs.indexOf(lang)],
              value:
                row.data.meanings?.find((meaning) => meaning.language_id === lang.id)?.value ?? '',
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
        }))
      }
      result={
        result && (
          <>
            <p>
              {t('words.importSuccess', { created: result.created, replaced: result.replaced })}
            </p>
            {result.errors.length > 0 && (
              <ImportProblems
                problems={result.errors.map((error) => ({
                  ...error,
                  message: errorText(t, error) ?? error.message,
                }))}
              />
            )}
          </>
        )
      }
      confirmLabel={t('words.importConfirm', { n: newRows.length + replaceCount })}
      confirmDisabled={
        existingQuery.isPending ||
        existingQuery.isError ||
        (newRows.length === 0 && replaceCount === 0)
      }
      onConfirm={confirm}
      onTemplate={() =>
        downloadCsv(
          'vocafolio-words-template.csv',
          toCsv([schema.headers, schema.headers.map(() => '')]),
        )
      }
      onFile={(file) => void handleFile(file)}
      onChangeFile={() => {
        setParsed(null)
        setFatalError(null)
      }}
      onClose={onClose}
    >
      <label className="block">
        <span className="field-label">{t('words.importLabelName')}</span>
        <input value={labelName} onChange={(e) => setLabelName(e.target.value)} className="input" />
      </label>
      <div className="import-summary">
        <p>{t('words.importSummaryNew', { n: newRows.length })}</p>
        {conflicts.length > 0 && (
          <p>{t('words.importSummaryConflicts', { n: conflicts.length })}</p>
        )}
        {!!parsed?.errors.length && (
          <p>{t('words.importSummarySkippedRows', { n: parsed.errors.length })}</p>
        )}
      </div>
      {!!parsed?.errors.length && <ImportProblems problems={parsed.errors} />}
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
                <div className="import-choice">
                  <button
                    type="button"
                    onClick={() => setConflictActions((a) => ({ ...a, [c.row]: 'skip' }))}
                    aria-pressed={actionFor(c.row) === 'skip'}
                  >
                    {t('words.importSkip')}
                  </button>
                  <button
                    type="button"
                    disabled={ambiguous(c.data.term)}
                    onClick={() => setConflictActions((a) => ({ ...a, [c.row]: 'replace' }))}
                    aria-pressed={actionFor(c.row) === 'replace'}
                  >
                    {t('words.importReplace')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {skipCount > 0 && <p>{t('words.importSummarySkippedConflicts', { n: skipCount })}</p>}
      {existingQuery.isPending && <p role="status">{t('library.updating')}</p>}
      {existingQuery.isError && (
        <ErrorNotice onRetry={() => void existingQuery.refetch()}>
          {t('desk.loadError')}
        </ErrorNotice>
      )}
      {importWords.error != null && (
        <ErrorNotice>{errorText(t, importWords.error) ?? importWords.error.message}</ErrorNotice>
      )}
    </ImportDialog>
  )
}

function ImportProblems({ problems }: { problems: { row: number; message: string }[] }) {
  const { t } = useTranslation()
  return (
    <ul className="import-problems">
      {problems.map((problem, index) => (
        <li key={index}>
          {t('words.importRowError', { row: problem.row, message: problem.message })}
        </li>
      ))}
    </ul>
  )
}
