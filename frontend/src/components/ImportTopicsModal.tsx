import { ImportDialog } from './ImportDialog'
import { downloadCsv, toCsv } from '../lib/csv'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { topicsApi } from '../api/topics'
import type { Topic } from '../types'
import { parseTopicsCsv, type TopicCsvRow } from '../lib/topicCsv'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { ErrorNotice } from './ErrorNotice'

export function ImportTopicsModal({
  courseId,
  topics,
  onClose,
  loading = false,
  loadError = false,
  onRetry,
}: {
  courseId: number
  topics: Topic[]
  loading?: boolean
  loadError?: boolean
  onRetry?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const notify = useOperationNotification()
  const fileRevision = useRef(0)
  const [reading, setReading] = useState(false)
  const [rows, setRows] = useState<TopicCsvRow[] | null>(null)
  const [error, setError] = useState(false)
  const [pending, setPending] = useState(false)
  const [added, setAdded] = useState<number | null>(null)
  const existing = new Set(topics.map((topic) => topic.title.trim().toLocaleLowerCase()))
  const seen = new Set(existing)
  const newRows = (rows ?? []).filter((row) => {
    const key = row.title.toLocaleLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  async function read(file: File) {
    const revision = ++fileRevision.current
    setReading(true)
    setError(false)
    setRows(null)
    try {
      const parsed = parseTopicsCsv(await file.text())
      if (revision !== fileRevision.current) return
      if (!parsed.length) throw new Error()
      setRows(parsed)
    } catch {
      if (revision === fileRevision.current) setError(true)
    } finally {
      if (revision === fileRevision.current) setReading(false)
    }
  }
  async function submit() {
    setPending(true)
    setError(false)
    try {
      const result = await topicsApi.importRows(courseId, newRows)
      if (result.complete) setAdded(result.created)
      else {
        setError(true)
        if (result.created) notify(t('topics.importSuccess', { n: result.created }))
      }
    } catch {
      setError(true)
    } finally {
      await qc.invalidateQueries({ queryKey: ['languages', courseId] })
      setPending(false)
    }
  }
  return (
    <ImportDialog
      title={t('topics.importTitle')}
      hint={t('topics.importHint')}
      busy={pending}
      reading={reading}
      error={!rows && error && t('topics.importError')}
      rows={
        rows &&
        newRows.map((row) => ({
          title: row.title,
          fields: [
            { label: t('topics.descPlaceholder'), value: row.description ?? '' },
            { label: t('words.fields.level'), value: row.level ?? '' },
            { label: t('nav.labels'), value: row.labels.join(', ') },
          ],
        }))
      }
      result={added !== null && <p>{t('topics.importSuccess', { n: added })}</p>}
      confirmLabel={t('topics.importConfirm', { n: newRows.length })}
      confirmDisabled={loading || loadError || !newRows.length}
      onConfirm={() => void submit()}
      onTemplate={() =>
        downloadCsv(
          'vocafolio-topics-template.csv',
          toCsv([
            ['title', 'description', 'level', 'labels'],
            ['', '', '', '[]'],
          ]),
        )
      }
      onFile={(file) => void read(file)}
      onChangeFile={() => {
        setRows(null)
        setError(false)
      }}
      onClose={onClose}
    >
      {loading && <p role="status">{t('library.updating')}</p>}
      {loadError && <ErrorNotice onRetry={onRetry}>{t('desk.loadError')}</ErrorNotice>}
      <p className="import-summary">
        {t('topics.importSummary', {
          n: newRows.length,
          skipped: (rows?.length ?? 0) - newRows.length,
        })}
      </p>
      {error && <ErrorNotice>{t('library.importPartialError')}</ErrorNotice>}
    </ImportDialog>
  )
}
