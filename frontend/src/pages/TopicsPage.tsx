import { NotebookMessage } from '../components/NotebookMessage'
import { EntryRowActions, EntryStatusMenu } from '../components/EntryRowActions'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { EntryStudyLink } from '../components/EntryStudyLink'
import { TopicNotebookDetail } from '../components/NotebookDetail'
import { useLabels } from '../hooks/useLabels'
import { topicsApi, type TopicInput } from '../api/topics'
import {
  NotebookHeading,
  ListMoreMenu,
  NotebookListEmpty,
  FilterChip as TopicFilterChip,
  FilterMenu,
  FilterSection,
  ActiveFilters,
  type ActiveFilter,
} from '../components/NotebookListControls'
import { ImportTopicsModal } from '../components/ImportTopicsModal'
import { downloadCsv } from '../lib/csv'
import { topicsToCsv } from '../lib/topicCsv'
import { useStableCallback } from '../hooks/useStableCallback'
import { LIST_START } from '../lib/scrollHistory'
import SearchField from '../components/SearchField'
import { labelColor } from '../components/labelColors'
import { ListPagination, type ListPageSize } from '../components/ListPagination'
import { TopicForm } from '../components/TopicForm'
import { QuickAddPanel } from '../components/QuickAddPanel'
import { memo, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '../hooks/useConfirm'
import { LoadingBar, PageSkeleton } from '../components/LoadingBar'
import { EntryDialog, EntryFormActions, EntryNavigation } from '../components/EntryDialog'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import {
  useDeleteTopic,
  usePendingTopicStatuses,
  useSetTopicStatus,
  useTopics,
  useUpdateTopic,
} from '../hooks/useTopics'
import type { Label, Topic, TopicStatus, WordLevel } from '../types'
import { EntrySaveError } from '../components/EntrySaveError'
import { ErrorNotice } from '../components/ErrorNotice'

const ALL_STATUSES: TopicStatus[] = ['new', 'learning', 'reviewing', 'learned']
const TOPIC_LEVELS: WordLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
type TopicSort =
  'created_asc' | 'created_desc' | 'term_asc' | 'term_desc' | 'level_asc' | 'level_desc'
const TOPIC_SORTS: TopicSort[] = [
  'created_asc',
  'created_desc',
  'term_asc',
  'term_desc',
  'level_asc',
  'level_desc',
]

export function TopicsPage() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const languageId = useLanguageId()
  const course = useCurrentCourse()
  const labels = useLabels(languageId, 'topic')
  const updateTopic = useUpdateTopic(languageId)
  const deleteTopic = useDeleteTopic(languageId)
  const saveStatus = useSetTopicStatus(languageId)
  const pendingStatuses = usePendingTopicStatuses(languageId)

  const [params, setParams] = useSearchParams()
  const [addOpen, setAddOpen] = useState(params.get('add') === '1')
  const search = params.get('search') ?? ''
  const [searchState, setSearchState] = useState({ url: search, input: search })
  if (searchState.url !== search) setSearchState({ url: search, input: search })
  const searchInput = searchState.url === search ? searchState.input : search
  function setSearchInput(input: string) {
    setSearchState({ url: search, input })
  }
  const statusFilters = ALL_STATUSES.filter((value) => params.getAll('status').includes(value))
  const labelFilters = [
    ...new Set(
      params
        .getAll('label')
        .map(Number)
        .filter((value) => Number.isInteger(value) && value > 0),
    ),
  ]
  const [importOpen, setImportOpen] = useState(false)
  const levelFilters = TOPIC_LEVELS.filter((value) => params.getAll('level').includes(value))
  const sort = TOPIC_SORTS.find((value) => value === params.get('sort')) ?? 'created_asc'
  const [pageSize, setPageSize] = useState<ListPageSize>(() => {
    const stored = Number(localStorage.getItem('lingua.topics.pageSize'))
    return [5, 10, 25, 50, 100].includes(stored) ? (stored as ListPageSize) : 10
  })
  const page = Math.max(1, Math.floor(Number(params.get('page')) || 1))
  function setPage(value: number, replace = false) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('page', String(value))
        return next
      },
      { replace, state: LIST_START },
    )
  }
  // Filters and sorting replace the address, so Back leaves the list instead of undoing them one by one.
  function setSort(value: TopicSort) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('sort', value)
        next.set('page', '1')
        return next
      },
      { replace: true },
    )
  }
  function toggleFilter(key: string, value: string | null) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        const values = current.getAll(key)
        next.delete(key)
        if (value !== null)
          (values.includes(value)
            ? values.filter((item) => item !== value)
            : [...values, value]
          ).forEach((item) => next.append(key, item))
        next.set('page', '1')
        return next
      },
      { replace: true },
    )
  }
  function clearFilters() {
    setSearchInput('')
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        ;['search', 'status', 'label', 'level', 'page'].forEach((key) => next.delete(key))
        return next
      },
      { replace: true },
    )
  }
  useEffect(() => {
    if (searchInput.trim() === search) return
    const timer = window.setTimeout(() => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          if (searchInput.trim()) next.set('search', searchInput.trim())
          else next.delete('search')
          next.set('page', '1')
          return next
        },
        { replace: true },
      )
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, searchInput, setParams])
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [editTopicObj, setEditTopicObj] = useState<Topic | null>(null)

  const query = {
    page,
    pageSize,
    search,
    statuses: statusFilters,
    levels: levelFilters,
    labelIds: labelFilters,
    sort,
  }
  const {
    data: result,
    isLoading,
    isError,
    isFetching,
    isPlaceholderData,
    refetch,
  } = useQuery({
    queryKey: ['languages', languageId, 'topics', 'page', query],
    queryFn: () => topicsApi.queryPage(languageId, query),
    enabled: languageId > 0,
    placeholderData: keepPreviousData,
  })
  const importTopics = useTopics(languageId, importOpen)
  const [navigationError, setNavigationError] = useState(false)
  const [transferError, setTransferError] = useState(false)
  const [exporting, setExporting] = useState(false)
  const list = result?.items ?? []
  const visible = list
  const total = result?.total ?? 0
  const totalPages = result?.total_pages ?? 1
  const currentPage = result?.page ?? page
  const selectedTopic = visible.find((topic) => topic.id === selectedTopicId) ?? visible[0] ?? null
  const selectedIndex = visible.findIndex((topic) => topic.id === selectedTopic?.id)
  const globalIndex = (currentPage - 1) * pageSize + selectedIndex
  async function navigateTopic(offset: number) {
    setNavigationError(false)
    const target = globalIndex + offset
    if (target < 0 || target >= total) return
    const targetPage = Math.floor(target / pageSize) + 1
    try {
      const next =
        targetPage === currentPage
          ? result
          : await topicsApi.queryPage(languageId, { ...query, page: targetPage })
      setSelectedTopicId(next?.items[target % pageSize]?.id ?? null)
      // The dialog stays open, so the list behind it must not take the focus.
      setParams(
        (current) => {
          const params = new URLSearchParams(current)
          params.set('page', String(targetPage))
          return params
        },
        { replace: true },
      )
    } catch {
      setNavigationError(true)
    }
  }

  function selectTopic(topic: Topic) {
    setSelectedTopicId(topic.id)
    if (!window.matchMedia('(min-width: 60rem)').matches) setPreviewOpen(true)
  }

  function submitEdit(values: TopicInput) {
    if (!editTopicObj) return
    updateTopic.mutate(
      { topicId: editTopicObj.id, data: values },
      {
        onSuccess: () => setEditTopicObj(null),
      },
    )
  }

  async function reloadEdited() {
    const topic = (await refetch()).data?.items.find((item) => item.id === editTopicObj?.id)
    updateTopic.reset()
    setEditTopicObj(topic ?? null)
  }

  function openEdit(topic: Topic) {
    updateTopic.reset()
    setSelectedTopicId(topic.id)
    setPreviewOpen(true)
    setEditTopicObj(topic)
  }

  const onRowAction = useStableCallback((action: RowAction, topic: Topic) => {
    if (action === 'edit') openEdit(topic)
    else if (action === 'delete') void remove(topic)
    else if (action === 'view') {
      setSelectedTopicId(topic.id)
      setPreviewOpen(true)
    } else selectTopic(topic)
  })
  const onRowStatus = useStableCallback((topicId: number, status: TopicStatus) => {
    if (status === 'reviewing' || status === 'learned') return
    saveStatus.mutate({ topicId, status })
  })

  async function remove(topic: Topic) {
    const ok = await confirm({
      message: t('topics.deleteConfirm', { name: topic.title }),
      kind: 'delete',
      entry: { title: topic.title, detail: topic.description },
    })
    if (ok) deleteTopic.mutate(topic.id, { onSuccess: () => setPreviewOpen(false) })
  }

  async function exportCsv() {
    const ok = await confirm({
      title: t('library.exportTopics'),
      message: t('topics.exportConfirm', { n: total }),
    })
    if (!ok) return
    setExporting(true)
    setTransferError(false)
    try {
      const rows: Topic[] = []
      let number = 1,
        pages = 1
      do {
        const batch = await topicsApi.queryPage(languageId, {
          ...query,
          page: number,
          pageSize: 100,
        })
        rows.push(...batch.items)
        pages = batch.total_pages
        number++
      } while (number <= pages)
      downloadCsv('topics.csv', topicsToCsv(rows))
    } catch {
      setTransferError(true)
    } finally {
      setExporting(false)
    }
  }

  const activeFilters: ActiveFilter[] = [
    ...statusFilters.map((status) => ({
      key: status,
      field: t('words.sortOptions.status'),
      value: t(`learning.${status}`),
      clear: () => toggleFilter('status', status),
    })),
    ...levelFilters.map((level) => ({
      key: level,
      field: t('words.fields.level'),
      value: level,
      clear: () => toggleFilter('level', level),
    })),
    ...(labels.data ?? [])
      .filter((label) => labelFilters.includes(label.id))
      .map((label) => ({
        key: `label-${label.id}`,
        field: t('nav.labels'),
        value: label.name,
        clear: () => toggleFilter('label', String(label.id)),
      })),
  ]
  const hasFilters = Boolean(search || activeFilters.length || labelFilters.length)
  return (
    <div className="notebook-spread library-page space-y-4">
      <NotebookHeading
        title={t('library.myTopics')}
        count={result ? t('topics.resultCount', { n: total }) : null}
        onAdd={() => setAddOpen(true)}
        addLabel={t('topics.add')}
      />
      {(updateTopic.isError || deleteTopic.isError || saveStatus.isError) && (
        <ErrorNotice>{t('desk.saveError')}</ErrorNotice>
      )}
      {navigationError && <ErrorNotice>{t('desk.loadError')}</ErrorNotice>}
      {transferError && <ErrorNotice>{t('library.exportError')}</ErrorNotice>}
      {importTopics.isError && <ErrorNotice>{t('desk.loadError')}</ErrorNotice>}
      {isLoading ? (
        <PageSkeleton label={t('common.loading')} />
      ) : isError ? (
        <NotebookMessage art="error" role="alert" text={t('desk.loadError')}>
          <button type="button" className="btn-secondary" onClick={() => void refetch()}>
            {t('insights.retry')}
          </button>
        </NotebookMessage>
      ) : (
        <div className="open-book is-even library-book">
          <section className="book-side is-plain" aria-label={t('nav.topics')}>
            <div className="notebook-list-toolbar">
              <SearchField
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('usability.searchTopics')}
                aria-label={t('usability.searchTopics')}
              />
              <FilterMenu
                activeCount={activeFilters.length}
                statuses={statusFilters}
                onStatus={(status) => toggleFilter('status', status)}
                sort={sort}
                sortOptions={TOPIC_SORTS}
                onSort={setSort}
              >
                <TopicFilterSections
                  labels={labels.data ?? []}
                  selectedLabels={labelFilters}
                  levels={levelFilters}
                  onLabel={(value) => {
                    toggleFilter('label', value === null ? null : String(value))
                  }}
                  onLevel={(value) => {
                    toggleFilter('level', value)
                  }}
                />
              </FilterMenu>
              <ListMoreMenu
                labelScope="topic"
                exporting={exporting}
                canExport={Boolean(total)}
                onExport={() => void exportCsv()}
                onImport={() => setImportOpen(true)}
              />
            </div>
            <ActiveFilters filters={activeFilters} onClear={clearFilters} />
            <p role="status" className="sr-only">
              {isFetching ? t('library.updating') : t('topics.resultCount', { n: total })}
            </p>
            <LoadingBar active={isFetching || exporting} label={t('library.updating')} />
            {total === 0 ? (
              <NotebookListEmpty
                icon={hasFilters ? 'search' : 'topics'}
                message={t(hasFilters ? 'usability.noMatches' : 'topics.empty')}
                add={
                  hasFilters
                    ? undefined
                    : { label: t('quickAdd.firstTopic'), onClick: () => setAddOpen(true) }
                }
                onClear={hasFilters ? clearFilters : undefined}
              />
            ) : (
              <ul
                className={`notebook-list ${isPlaceholderData ? 'is-stale' : ''}`}
                data-list-start
                tabIndex={-1}
                aria-busy={isFetching}
              >
                {visible.map((topic) => (
                  <TopicListRow
                    key={topic.id}
                    topic={topic}
                    selected={topic.id === selectedTopic?.id}
                    status={pendingStatuses.get(topic.id) ?? topic.status}
                    onAction={onRowAction}
                    onSetStatus={onRowStatus}
                  />
                ))}
              </ul>
            )}
            {total > 0 && (
              <ListPagination
                kind="topics"
                page={isPlaceholderData ? page : currentPage}
                shownPage={currentPage}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPage={setPage}
                onPageSize={(size) => {
                  const firstIndex = (currentPage - 1) * pageSize
                  setPageSize(size)
                  localStorage.setItem('lingua.topics.pageSize', String(size))
                  setPage(Math.floor(firstIndex / size) + 1, true)
                }}
              />
            )}
          </section>
          <aside className="book-page notebook-detail-panel" aria-label={t('topics.entry')}>
            {selectedTopic ? (
              <TopicNotebookDetail
                key={selectedTopic.id}
                topic={selectedTopic}
                onEdit={() => openEdit(selectedTopic)}
              />
            ) : (
              <p className="py-8 text-sm text-slate-500">{t('topics.selectHint')}</p>
            )}
          </aside>
        </div>
      )}

      {importOpen && (
        <ImportTopicsModal
          courseId={languageId}
          topics={importTopics.data ?? []}
          loading={importTopics.isPending}
          loadError={importTopics.isError}
          onRetry={() => void importTopics.refetch()}
          onClose={() => setImportOpen(false)}
        />
      )}

      {(editTopicObj || (previewOpen && selectedTopic)) && (
        <EntryDialog
          key={editTopicObj ? 'edit' : 'preview'}
          form={Boolean(editTopicObj)}
          entryTitle={!editTopicObj}
          title={
            editTopicObj ? t('topics.editTitle') : (selectedTopic?.title ?? t('editor.viewTopic'))
          }
          subtitle={!editTopicObj ? `${globalIndex + 1} / ${total}` : undefined}
          eyebrow={editTopicObj ? undefined : t('topics.entry')}
          entryKey={editTopicObj?.id ?? selectedTopic?.id}
          busy={updateTopic.isPending}
          onClose={() => {
            setEditTopicObj(null)
            setPreviewOpen(false)
          }}
          navigation={
            !editTopicObj ? (
              <EntryNavigation
                hasPrevious={globalIndex > 0}
                hasNext={globalIndex < total - 1}
                onPrevious={() => void navigateTopic(-1)}
                onNext={() => void navigateTopic(1)}
              />
            ) : undefined
          }
          footer={
            editTopicObj ? (
              <EntryFormActions
                formId="topic-edit-form"
                submitting={updateTopic.isPending}
                submitLabel={t('common.save')}
                submittingLabel={t('common.saving')}
                onCancel={() => setEditTopicObj(null)}
              />
            ) : (
              <>
                <button
                  type="button"
                  className="entry-dialog-delete"
                  onClick={() => void remove(selectedTopic!)}
                >
                  {t('library.deleteTopic')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => openEdit(selectedTopic!)}
                >
                  {t('common.edit')}
                </button>
                <EntryStudyLink
                  kind="topic"
                  id={selectedTopic!.id}
                  title={selectedTopic!.title}
                  status={selectedTopic!.status}
                  nextReview={selectedTopic!.next_review_date}
                />
              </>
            )
          }
        >
          {editTopicObj ? (
            <>
              <EntrySaveError
                error={updateTopic.error}
                mine={{
                  title: updateTopic.variables?.data.title ?? '',
                  detail: updateTopic.variables?.data.description,
                }}
                loadSaved={() =>
                  topicsApi.get(languageId, editTopicObj.id).then((topic) => ({
                    title: topic.title,
                    detail: topic.description,
                    version: topic.version,
                  }))
                }
                onKeepMine={(version) =>
                  submitEdit({ ...(updateTopic.variables!.data as TopicInput), version })
                }
                onReload={() => void reloadEdited()}
              />
              <TopicForm
                key={`${editTopicObj.id}-${editTopicObj.version}`}
                formId="topic-edit-form"
                courseId={languageId}
                initial={editTopicObj}
                onSubmit={submitEdit}
              />
            </>
          ) : (
            <div className="entry-reader">
              <TopicNotebookDetail key={selectedTopic!.id} topic={selectedTopic!} />
            </div>
          )}
        </EntryDialog>
      )}

      {addOpen && course && (
        <QuickAddPanel kind="topic" course={course} onClose={() => setAddOpen(false)} />
      )}
    </div>
  )
}
function TopicFilterSections({
  labels,
  selectedLabels,
  levels,
  onLabel,
  onLevel,
}: {
  labels: Label[]
  selectedLabels: number[]
  levels: WordLevel[]
  onLabel: (value: number | null) => void
  onLevel: (value: WordLevel | null) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <FilterSection title={t('words.fields.level')}>
        <TopicFilterChip active={levels.length === 0} onClick={() => onLevel(null)}>
          {t('learning.all')}
        </TopicFilterChip>
        {TOPIC_LEVELS.map((level) => (
          <TopicFilterChip
            key={level}
            active={levels.includes(level)}
            onClick={() => onLevel(level)}
          >
            {level}
          </TopicFilterChip>
        ))}
      </FilterSection>
      <FilterSection title={t('labels.filterByLabel')}>
        <TopicFilterChip active={selectedLabels.length === 0} onClick={() => onLabel(null)}>
          {t('labels.all')}
        </TopicFilterChip>
        {labels.map((item) => (
          <TopicFilterChip
            key={item.id}
            active={selectedLabels.includes(item.id)}
            color={labelColor(item.color)}
            onClick={() => onLabel(item.id)}
          >
            {item.name}
          </TopicFilterChip>
        ))}
      </FilterSection>
    </>
  )
}

type RowAction = 'select' | 'view' | 'edit' | 'delete'

const TopicListRow = memo(function TopicListRow({
  topic,
  status,
  selected,
  onAction,
  onSetStatus,
}: {
  topic: Topic
  status: TopicStatus
  selected: boolean
  onAction: (action: RowAction, topic: Topic) => void
  onSetStatus: (topicId: number, status: TopicStatus) => void
}) {
  return (
    <li
      className={`notebook-entry-card cursor-pointer ${selected ? 'is-selected' : ''}`}
      onClick={() => onAction('select', topic)}
    >
      <div className="notebook-row-heading">
        <button
          type="button"
          className="notebook-row-term notebook-row-select"
          aria-pressed={selected}
          onClick={(event) => {
            event.stopPropagation()
            onAction('select', topic)
          }}
        >
          {topic.title}
        </button>
      </div>
      <p>{topic.description || '—'}</p>
      <EntryStatusMenu
        kind="topic"
        status={status}
        name={topic.title}
        onChange={(next) => onSetStatus(topic.id, next)}
      />
      <EntryRowActions
        name={topic.title}
        onView={() => onAction('view', topic)}
        onEdit={() => onAction('edit', topic)}
        onDelete={() => onAction('delete', topic)}
      />
    </li>
  )
})
