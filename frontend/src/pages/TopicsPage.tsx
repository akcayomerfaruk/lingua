import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { TopicNotebookDetail } from '../components/NotebookDetail'
import { useLabels } from '../hooks/useLabels'
import { topicsApi, type TopicInput } from '../api/topics'
import { NotebookHeading, FilterChip as TopicFilterChip, ActiveFilterChip, TransferIcon } from '../components/NotebookListControls'
import { ImportTopicsModal } from '../components/ImportTopicsModal'
import { downloadCsv } from '../lib/csv'
import { topicsToCsv } from '../lib/topicCsv'
import SearchField from '../components/SearchField'
import { LabelBadge } from '../components/LabelBadge'
import { labelColor } from '../components/labelColors'
import { ListPagination, type ListPageSize } from '../components/ListPagination'
import { TopicForm } from '../components/TopicForm'
import { WordFormDrawer } from '../components/WordFormDrawer'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '../hooks/useConfirm'
import { LoadingState } from '../components/LoadingBar'
import { EntryDialog, EntryFormActions, EntryNavigation } from '../components/EntryDialog'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useCreateTopic, useDeleteTopic, useTopics, useUpdateTopic } from '../hooks/useTopics'
import type { Label, Topic, TopicStatus, WordLevel } from '../types'

const ALL_STATUSES: TopicStatus[] = ['new', 'learning', 'reviewing', 'learned']
const TOPIC_LEVELS: WordLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
type TopicSort = 'created_asc' | 'created_desc' | 'term_asc' | 'term_desc' | 'level_asc' | 'level_desc'
const TOPIC_SORTS: TopicSort[] = ['created_asc', 'created_desc', 'term_asc', 'term_desc', 'level_asc', 'level_desc']

const STATUS_STYLE: Record<TopicStatus, string> = {
  new: 'bg-slate-100 text-slate-600',
  learning: 'bg-amber-100 text-amber-700',
  reviewing: 'bg-blue-100 text-blue-700',
  learned: 'bg-emerald-100 text-emerald-700',
}

export function TopicsPage() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const languageId = useLanguageId()
  const labels = useLabels(languageId, 'topic')
  const createTopic = useCreateTopic(languageId)
  const updateTopic = useUpdateTopic(languageId)
  const deleteTopic = useDeleteTopic(languageId)

  const [params] = useSearchParams()
  const [addOpen, setAddOpen] = useState(params.get('add') === '1')
  const [search, setSearch] = useState('')
  const [statusFilters, setStatusFilters] = useState<TopicStatus[]>([])
  const [labelFilters, setLabelFilters] = useState<number[]>([])
  const [importOpen, setImportOpen] = useState(false)
  const [levelFilters, setLevelFilters] = useState<WordLevel[]>([])
  const [sort, setSort] = useState<TopicSort>('created_asc')
  const [pageSize, setPageSize] = useState<ListPageSize>(() => {
    const stored = Number(localStorage.getItem('lingua.topics.pageSize'))
    return [5, 10, 25, 50, 100].includes(stored) ? stored as ListPageSize : 10
  })
  const [page, setPage] = useState(1)
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [editTopicObj, setEditTopicObj] = useState<Topic | null>(null)

  const query = {page, pageSize, search, statuses:statusFilters, levels:levelFilters, labelIds:labelFilters, sort}
  const {data: result, isLoading, isError, refetch} = useQuery({
    queryKey:['languages', languageId, 'topics', 'page', query],
    queryFn:() => topicsApi.queryPage(languageId, query), enabled:languageId > 0, placeholderData:keepPreviousData,
  })
  const importTopics = useTopics(languageId, importOpen)
  const [transferError, setTransferError] = useState(false)
  const [exporting, setExporting] = useState(false)
  const list = result?.items ?? []
  const visible = list
  const total = result?.total ?? 0
  const totalPages = result?.total_pages ?? 1
  const currentPage = result?.page ?? page
  const selectedTopic = visible.find(topic => topic.id === selectedTopicId) ?? visible[0] ?? null
  const selectedIndex = visible.findIndex(topic => topic.id === selectedTopic?.id)
  const globalIndex = (currentPage - 1) * pageSize + selectedIndex
  async function navigateTopic(offset: number) {
    const target = globalIndex + offset
    if (target < 0 || target >= total) return
    const targetPage = Math.floor(target / pageSize) + 1
    try {
      const next = targetPage === currentPage ? result : await topicsApi.queryPage(languageId, {...query, page:targetPage})
      setSelectedTopicId(next?.items[target % pageSize]?.id ?? null)
      setPage(targetPage)
    } catch { setTransferError(true) }
  }

  function selectTopic(topic: Topic) {
    setSelectedTopicId(topic.id)
    if (window.innerWidth < 1100) setPreviewOpen(true)
  }

  function toggleStatus(status: TopicStatus) {
    setStatusFilters(current => current.includes(status) ? current.filter(value => value !== status) : [...current, status])
    setPage(1)
  }

  function submitAdd(values: TopicInput) {
    createTopic.mutate(
      values,
      { onSuccess: () => setAddOpen(false) },
    )
  }

  function submitEdit(values: TopicInput) {
    if (!editTopicObj) return
    updateTopic.mutate(
      { topicId: editTopicObj.id, data: values },
      {
        onSuccess: () => setEditTopicObj(null),
      }
    )
  }

  function openEdit(topic: Topic) {
    setSelectedTopicId(topic.id)
    setPreviewOpen(true)
    setEditTopicObj(topic)
  }

  function setStatus(topicId: number, status: TopicStatus) {
    if (status === 'reviewing' || status === 'learned') return
    updateTopic.mutate({ topicId, data: { status } })
  }

  async function remove(topicId: number) {
    const ok = await confirm({
      message: t('topics.deleteConfirm'),
      confirmLabel: t('common.delete'),
      danger: true,
    })
    if (ok) deleteTopic.mutate(topicId, { onSuccess: () => setPreviewOpen(false) })
  }

  async function exportCsv() {
    const ok = await confirm({ message: t('topics.exportConfirm', { n: total }), confirmLabel: t('words.export') })
    if (!ok) return
    setExporting(true); setTransferError(false)
    try {
      const rows: Topic[] = []
      let number = 1, pages = 1
      do {
        const batch = await topicsApi.queryPage(languageId, {...query, page:number, pageSize:100})
        rows.push(...batch.items); pages = batch.total_pages; number++
      } while (number <= pages)
      downloadCsv('topics.csv', topicsToCsv(rows))
    } catch { setTransferError(true) } finally {setExporting(false)}
  }

  return (
    <div className="space-y-4">
      <NotebookHeading eyebrow={t('topics.eyebrow')} title={t('nav.topics')} description={t('usability.topicsHint')} labelScope="topic" onAdd={() => setAddOpen(true)} addLabel={t('topics.add')} />
      {(createTopic.isError || updateTopic.isError || deleteTopic.isError || transferError || importTopics.isError) && <p role="alert" className="text-rose-600">{t('desk.saveError')}</p>}
      {isLoading ? (
        <LoadingState label={t('common.loading')} />
      ) : isError ? <div className="usability-empty" role="alert"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void refetch()}>{t('insights.retry')}</button></div> : (
        <div className="notebook-columns">
          <section className="min-w-0 space-y-4" aria-label={t('nav.topics')}>
            <div className="flex flex-col gap-2 xl:flex-row">
              <SearchField value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder={t('usability.searchTopics')} aria-label={t('usability.searchTopics')} className="flex-1" />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!total || exporting} className="btn-ghost relative shrink-0 overflow-hidden" onClick={() => void exportCsv()}><TransferIcon />{t('words.export')}</button>
                <button type="button" className="btn-ghost shrink-0" onClick={() => setImportOpen(true)}><TransferIcon importing />{t('words.import')}</button>
              </div>
            </div>
            <div className="notebook-status-toolbar">
              <div className="flex flex-wrap items-center gap-2">
                <TopicFilterChip active={statusFilters.length === 0} onClick={() => { setStatusFilters([]); setPage(1) }}>{t('learning.all')}</TopicFilterChip>
                {ALL_STATUSES.map(status => <TopicFilterChip key={status} active={statusFilters.includes(status)} onClick={() => toggleStatus(status)}>{t(`learning.${status}`)}</TopicFilterChip>)}
              </div>
              <div className="flex items-center justify-end gap-2 sm:justify-start">
                <TopicFilterMenu labels={labels.data ?? []} selectedLabels={labelFilters} levels={levelFilters}
                  onLabel={value => { setLabelFilters(current => value === null ? [] : current.includes(value) ? current.filter(id => id !== value) : [...current, value]); setPage(1) }}
                  onLevel={value => { setLevelFilters(current => value === null ? [] : current.includes(value) ? current.filter(level => level !== value) : [...current, value]); setPage(1) }} />
                <TopicSortMenu value={sort} onChange={value => { setSort(value); setPage(1) }} />
              </div>
            </div>
            {(levelFilters.length > 0 || labelFilters.length > 0) && <div className="flex flex-wrap items-center gap-2">
              {TOPIC_LEVELS.filter(level => levelFilters.includes(level)).map(level => <ActiveFilterChip key={level} onClear={() => { setLevelFilters(current => current.filter(value => value !== level)); setPage(1) }}>{t('words.fields.level')}: {level}</ActiveFilterChip>)}
              {(labels.data ?? []).filter(label => labelFilters.includes(label.id)).map(label => <ActiveFilterChip key={label.id} onClear={() => { setLabelFilters(current => current.filter(id => id !== label.id)); setPage(1) }}>{t('labels.filterByLabel')}: {label.name}</ActiveFilterChip>)}
            </div>}
            <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
              <span>{t('topics.resultCount', { n: total })}</span>
              {(search || statusFilters.length > 0 || labelFilters.length > 0 || levelFilters.length > 0) && <button className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700" onClick={() => { setSearch(''); setStatusFilters([]); setLabelFilters([]); setLevelFilters([]); setPage(1) }}><span aria-hidden="true" className="text-base leading-none text-slate-400">×</span>{t('usability.clearFilters')}</button>}
            </div>
            {total === 0 ? <div className="card mx-auto flex w-full max-w-2xl flex-col items-center gap-1 border-dashed bg-white/50 p-10 text-center"><span className="text-3xl">{list.length ? '⌕' : '▤'}</span><p className="text-slate-400">{(search || statusFilters.length || labelFilters.length || levelFilters.length) ? t('usability.noMatches') : t('topics.empty')}</p>{!list.length && <button className="btn-primary mt-4" onClick={() => setAddOpen(true)}>{t('topics.add')}</button>}</div> : <ul className="notebook-list">
              {visible.map((topic, index) => <TopicListRow key={topic.id} topic={topic} position={(currentPage - 1) * pageSize + index + 1} selected={topic.id === selectedTopic?.id} onSelect={() => selectTopic(topic)} onView={() => { setSelectedTopicId(topic.id); setPreviewOpen(true) }} onEdit={() => openEdit(topic)} onDelete={() => void remove(topic.id)} onSetStatus={status => setStatus(topic.id, status)} t={t} />)}
            </ul>}
            {total > 0 && <ListPagination kind="topics" page={currentPage} pageSize={pageSize} total={total} totalPages={totalPages} onPage={setPage} onPageSize={size => { const firstIndex = (currentPage - 1) * pageSize; setPageSize(size); localStorage.setItem('lingua.topics.pageSize', String(size)); setPage(Math.floor(firstIndex / size) + 1) }} />}
          </section>
          <aside className="notebook-page notebook-side notebook-detail-panel" aria-label={t('topics.entry')}>
            {selectedTopic ? <TopicNotebookDetail key={selectedTopic.id} topic={selectedTopic} onEdit={() => openEdit(selectedTopic)} onExpand={() => setPreviewOpen(true)} /> : <p className="py-8 text-sm text-slate-500">{t('topics.selectHint')}</p>}
          </aside>
        </div>
      )}

      {importOpen && importTopics.data && <ImportTopicsModal courseId={languageId} topics={importTopics.data ?? []} onClose={() => setImportOpen(false)} />}

      {(editTopicObj || (previewOpen && selectedTopic)) && <EntryDialog
        title={t(editTopicObj ? 'topics.editTitle' : 'editor.viewTopic')} eyebrow={t('topics.eyebrow')}
        entryKey={editTopicObj?.id ?? selectedTopic?.id}
        busy={updateTopic.isPending} onClose={() => { setEditTopicObj(null); setPreviewOpen(false) }}
        navigation={!editTopicObj ? <EntryNavigation hasPrevious={globalIndex > 0} hasNext={globalIndex < total - 1} onPrevious={() => void navigateTopic(-1)} onNext={() => void navigateTopic(1)} /> : undefined}
        footer={editTopicObj ? <EntryFormActions formId="topic-edit-form" submitting={updateTopic.isPending} submitLabel={t('common.save')} submittingLabel={t('common.saving')} onCancel={() => setEditTopicObj(null)} /> : <><button type="button" className="entry-dialog-delete" onClick={() => void remove(selectedTopic!.id)}>{t('common.remove')}</button><button type="button" className="btn-primary" onClick={() => openEdit(selectedTopic!)}>{t('common.edit')}</button></>}>
        {editTopicObj ? <TopicForm key={editTopicObj.id} formId="topic-edit-form" courseId={languageId} initial={editTopicObj} labels={labels.data ?? []} saveError={updateTopic.isError} onSubmit={submitEdit} /> : <div className="entry-reader"><TopicNotebookDetail key={selectedTopic!.id} topic={selectedTopic!} showCaption={false} /></div>}
      </EntryDialog>}

      {addOpen && (
        <WordFormDrawer eyebrow={t('topics.eyebrow')} title={t('topics.addTitle')} formId="topic-add-form" submitting={createTopic.isPending}
          submitLabel={t('topics.add')} submittingLabel={t('common.adding')} onClose={() => setAddOpen(false)}>
          <TopicForm formId="topic-add-form" courseId={languageId} labels={labels.data ?? []}
            saveError={createTopic.isError} onSubmit={submitAdd} />
        </WordFormDrawer>
      )}


    </div>
  )
}
function TopicFilterMenu({ labels, selectedLabels, levels, onLabel, onLevel }: {
  labels: Label[]
  selectedLabels: number[]
  levels: WordLevel[]
  onLabel: (value: number | null) => void
  onLevel: (value: WordLevel | null) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return <div ref={ref} className="relative">
    <button type="button" onClick={() => setOpen(current => !current)} className="btn-ghost px-3">{t('words.filters')}{(selectedLabels.length > 0 || levels.length > 0) && <span className="ml-1 rounded-full bg-sage-100 px-1.5 py-0.5 text-[10px] font-semibold text-sage-700">{selectedLabels.length + levels.length}</span>}</button>
    {open && <div className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
      <section className="mb-3"><h3 className="mb-1.5 text-xs font-semibold text-slate-500">{t('words.fields.level')}</h3>
        <div className="flex flex-wrap gap-1.5"><TopicFilterChip active={levels.length === 0} onClick={() => onLevel(null)}>{t('learning.all')}</TopicFilterChip>
          {TOPIC_LEVELS.map(level => <TopicFilterChip key={level} active={levels.includes(level)} onClick={() => onLevel(level)}>{level}</TopicFilterChip>)}
        </div>
      </section>
      <h3 className="mb-1.5 text-xs font-semibold text-slate-500">{t('labels.filterByLabel')}</h3>
      <div className="flex flex-wrap gap-1.5">
        <TopicFilterChip active={selectedLabels.length === 0} onClick={() => onLabel(null)}>{t('labels.all')}</TopicFilterChip>
        {labels.map(item => <TopicFilterChip key={item.id} active={selectedLabels.includes(item.id)} color={labelColor(item.color)} onClick={() => onLabel(item.id)}>{item.name}</TopicFilterChip>)}
      </div>
    </div>}
  </div>
}

function TopicSortMenu({ value, onChange }: { value: TopicSort; onChange: (value: TopicSort) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return <div ref={ref} className="relative">
    <button type="button" onClick={() => setOpen(current => !current)} className="btn-ghost cursor-pointer px-3">{t('words.sort')}</button>
    {open && <div className="absolute right-0 z-40 mt-2 min-w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
      {TOPIC_SORTS.map(option => <button key={option} type="button" onClick={() => { onChange(option); setOpen(false) }} className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 ${value === option ? 'text-sage-700' : 'text-slate-600'}`}><span className="w-3 text-[10px]">{value === option ? '✓' : ''}</span>{t(`words.sortOptions.${option}`)}</button>)}
    </div>}
  </div>
}

function TopicListRow({ topic, position, selected, onSelect, onView, onEdit, onDelete, onSetStatus, t }: {
  topic: Topic; position: number; selected: boolean; onSelect: () => void; onView: () => void; onEdit: () => void; onDelete: () => void;
  onSetStatus: (status: TopicStatus) => void; t: (key: string) => string
}) {
  const visibleLabels = topic.labels.slice(0, 2)
  function action(event: React.MouseEvent, callback: () => void) { event.stopPropagation(); callback() }
  return <li className={`notebook-word-row group cursor-pointer focus-within:z-50 ${selected ? 'is-selected' : ''}`} onClick={onSelect}
    onKeyDown={event => { if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) { event.preventDefault(); onSelect() } }} tabIndex={0}>
    <div className="notebook-row-grid">
      <span className="self-start pt-1 text-xs tabular-nums text-slate-500">{String(position).padStart(2, '0')}</span>
      <div className="min-w-0"><div className="notebook-row-term">{topic.title}</div><p className="truncate text-sm text-slate-500">{topic.description || '—'}</p></div>
      <div className="notebook-row-meta">{topic.level && <span className="rounded-md bg-sage-50 px-2 py-1 text-xs font-medium text-sage-600">{topic.level}</span>}{visibleLabels.map(label => <LabelBadge key={label.id} label={label} />)}{topic.labels.length > 2 && <span className="text-xs text-slate-400">+{topic.labels.length - 2}</span>}{topic.next_review_date && <span>{t('topics.nextReview')}: {topic.next_review_date}</span>}</div>
      <div className="notebook-row-actions">
        <div onClick={event => event.stopPropagation()}><StatusDropdown topic={topic} onSetStatus={onSetStatus} t={t} /></div>
        <div className="flex shrink-0 items-center justify-end gap-1">
          <button type="button" className="btn-icon" title={t('words.preview')} aria-label={t('words.preview')} onClick={event => action(event, onView)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg></button>
          <button type="button" className="btn-icon" title={t('common.edit')} aria-label={t('common.edit')} onClick={event => action(event, onEdit)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true"><path d="m4 20 4.2-1 10.6-10.6a2.1 2.1 0 0 0-3-3L5.2 16 4 20Z"/></svg></button>
          <button type="button" className="btn-icon text-slate-400 hover:bg-rose-50 hover:text-rose-600" title={t('common.delete')} aria-label={t('common.delete')} onClick={event => action(event, onDelete)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg></button>
        </div>
      </div>
    </div>
  </li>
}

function StatusDropdown({ topic, onSetStatus, t }: { topic: Topic; onSetStatus: (s: TopicStatus) => void; t: (key: string) => string }) {
  const { t: translate } = useTranslation()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      const target = e.target as Node
      if (!ref.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  async function pick(status: TopicStatus) {
    setOpen(false)
    if (status === topic.status) return
    const reset = topic.status === 'reviewing' || topic.status === 'learned'
    const ok = await confirm({
      message: translate(reset ? 'topics.resetConfirm' : 'topics.changeConfirm', { status: t(`learning.${status}`) }),
      confirmLabel: t('common.yes'),
      danger: reset,
    })
    if (ok) onSetStatus(status)
  }

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[topic.status]}`}
      >
        {t(`learning.${topic.status}`)}
        <span className="opacity-60">▾</span>
      </button>
      {open && (
        <div
          className="absolute right-0 z-[60] mt-1 min-w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        >
          {ALL_STATUSES.filter(s => s === 'new' || s === 'learning').map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void pick(s)}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-slate-50 ${topic.status === s ? 'text-sage-700' : 'text-slate-600'}`}
            >
              <span className="w-3">{topic.status === s ? '✓' : ''}</span>
              {t(`learning.${s}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
