import { ImportPreview } from './ImportPreview'
import { downloadCsv, toCsv } from '../lib/csv'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { topicsApi } from '../api/topics'
import { labelsApi } from '../api/labels'
import type { Topic } from '../types'
import { parseTopicsCsv, type TopicCsvRow } from '../lib/topicCsv'
import { Modal } from './Modal'


export function ImportTopicsModal({ courseId, topics, onClose, loading = false, loadError = false, onRetry }: { courseId: number; topics: Topic[]; loading?: boolean; loadError?: boolean; onRetry?: () => void; onClose: () => void }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const fileRevision = useRef(0)
  const [reading, setReading] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<TopicCsvRow[]>([])
  const [error, setError] = useState(false)
  const [pending, setPending] = useState(false)
  const [created, setCreated] = useState(0)
  const [done, setDone] = useState(false)
  const existing = new Set(topics.map(topic => topic.title.trim().toLocaleLowerCase()))
  const seen = new Set(existing)
  const newRows = rows.filter(row => {
    const key = row.title.toLocaleLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  async function read(file: File) {
    const revision = ++fileRevision.current
    setReading(true); setError(false); setDone(false); setCreated(0); setRows([])
    try { const parsed = parseTopicsCsv(await file.text()); if (revision !== fileRevision.current) return; if (!parsed.length) throw new Error(); setRows(parsed) }
    catch { if (revision === fileRevision.current) setError(true) }
    finally { if (revision === fileRevision.current) setReading(false) }
  }
  async function submit() {
    setPending(true); setError(false)
    let added = 0
    try {
      const labels = await labelsApi.list(courseId, 'topic')
      const byName = new Map(labels.map(label => [label.name.trim().toLocaleLowerCase(), label.id]))
      const latest = await topicsApi.list(courseId)
      const known = new Set(latest.map(topic => topic.title.trim().toLocaleLowerCase()))
      let order = Math.max(-1, ...latest.map(topic => topic.order_index)) + 1
      for (const row of newRows) {
        if (known.has(row.title.toLocaleLowerCase())) continue
        const labelIds: number[] = []
        for (const name of row.labels) {
          const key = name.trim().toLocaleLowerCase()
          let id = byName.get(key)
          if (id === undefined) { id = (await labelsApi.create(courseId, { name: name.trim() }, 'topic')).id; byName.set(key, id) }
          labelIds.push(id)
        }
        await topicsApi.create(courseId, { title: row.title, description: row.description, level: row.level, label_ids: labelIds, status: 'new', order_index: order++ })
        known.add(row.title.toLocaleLowerCase()); added++; setCreated(added)
      }
      setDone(true)
    } catch { setError(true) } finally {
      await qc.invalidateQueries({ queryKey: ['languages', courseId] })
      setPending(false)
    }
  }
  return <Modal title={t('topics.importTitle')} onClose={() => { if (!pending) onClose() }} maxWidth="max-w-2xl" className="library-modal" busy={pending}>
    <div className="space-y-4">
      {loading && <p role="status">{t('library.updating')}</p>}
      {loadError && <p role="alert">{t('desk.loadError')} <button type="button" onClick={onRetry}>{t('insights.retry')}</button></p>}
      <p className="text-sm text-slate-500">{t('topics.importHint')}</p><button type="button" className="btn-ghost" disabled={pending || reading} onClick={() => downloadCsv('lingua-topics-template.csv', toCsv([['title','description','level','labels'],['','','','[]']]))}>{t('library.template')}</button>
      <input ref={fileInput} type="file" accept=".csv,.txt" className="hidden" disabled={pending} onChange={event => { const file = event.target.files?.[0]; if (file) void read(file); event.target.value = '' }} />
      <button type="button" disabled={pending} className="w-full cursor-pointer rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 hover:border-sage-400" onClick={() => fileInput.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!pending && event.dataTransfer.files[0]) void read(event.dataTransfer.files[0]) }}>{t('words.importDropHint')}</button>
      {rows.length > 0 && !done && <><p className="text-sm text-slate-600">{t('topics.importSummary', { n: newRows.length, skipped: rows.length - newRows.length })}</p><ImportPreview rows={newRows.map(row => ({title:row.title, fields:[{label:t('topics.descPlaceholder'),value:row.description ?? ''},{label:t('words.fields.level'),value:row.level ?? ''},{label:t('nav.labels'),value:row.labels.join(', ')}]}))}/></>}
      {reading && <p role="status">{t('common.loading')}</p>}
      {created > 0 && <p role="status" className="text-sm text-sage-700">{t('topics.importSuccess', { n: created })}</p>}
      {error && <p role="alert" className="text-sm text-rose-600">{t(rows.length ? 'library.importPartialError' : 'topics.importError')}</p>}
      <div className="flex justify-end gap-2"><button type="button" disabled={pending} className="btn-ghost" onClick={onClose}>{t('common.close')}</button>{!done && <button type="button" className="btn-primary" disabled={pending || reading || loading || loadError || !newRows.length} onClick={() => void submit()}>{pending ? t('common.adding') : t('topics.importConfirm', { n: newRows.length })}</button>}</div>
    </div>
  </Modal>
}
