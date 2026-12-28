import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { topicsApi, type TopicInput } from '../api/topics'
import { EntryDialog, EntryFormActions } from '../components/EntryDialog'
import { EntryListFilters } from '../components/EntryListFilters'
import { EntryListRow, type RowAction } from '../components/EntryListRow'
import { EntryPageBar } from '../components/EntryPageBar'
import { EntrySaveError } from '../components/EntrySaveError'
import { ErrorNotice } from '../components/ErrorNotice'
import { ImportTopicsModal } from '../components/ImportTopicsModal'
import { ListPagination } from '../components/ListPagination'
import { LoadingBar, PageSkeleton } from '../components/LoadingBar'
import { TopicNotebookDetail } from '../components/NotebookDetail'
import {
  ActiveFilters,
  ListMoreMenu,
  NotebookHeading,
  NotebookListEmpty,
} from '../components/NotebookListControls'
import { MessageArtwork, MessageBook } from '../components/NotebookMessage'
import { QuickAddPanel } from '../components/QuickAddPanel'
import SearchField from '../components/SearchField'
import { TopicForm } from '../components/TopicForm'
import { useActiveFilters } from '../hooks/useActiveFilters'
import { useConfirm } from '../hooks/useConfirm'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { useEntryListQuery } from '../hooks/useEntryListQuery'
import { useEntryPage } from '../hooks/useEntryPage'
import { useLabels } from '../hooks/useLabels'
import { useStableCallback } from '../hooks/useStableCallback'
import {
  useDeleteTopic,
  usePendingTopicStatuses,
  useSetTopicStatus,
  useTopics,
  useUpdateTopic,
} from '../hooks/useTopics'
import { useWideScreen } from '../hooks/useWideScreen'
import { downloadCsv } from '../lib/csv'
import { topicsToCsv } from '../lib/topicCsv'
import type { Topic, TopicStatus } from '../types'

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

  const wide = useWideScreen()
  const entryPage = useEntryPage()
  const entries = useEntryListQuery('topics')
  const { page, pageSize } = entries
  const [addOpen, setAddOpen] = useState(
    () => new URLSearchParams(window.location.search).get('add') === '1',
  )
  const [importOpen, setImportOpen] = useState(false)
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null)
  const [editTopicObj, setEditTopicObj] = useState<Topic | null>(null)

  const query = {
    page,
    pageSize,
    search: entries.search,
    statuses: entries.statuses,
    levels: entries.levels,
    labelIds: entries.labelIds,
    sort: entries.sort,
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
  const visible = result?.items ?? []
  const total = result?.total ?? 0
  const totalPages = result?.total_pages ?? 1
  const currentPage = result?.page ?? page
  // Gone from this page of the list, for example with an old address: the list is shown again.
  const entryTopic = visible.find((topic) => topic.id === entryPage.entryId)
  const selectedTopic =
    entryTopic ?? visible.find((topic) => topic.id === selectedTopicId) ?? visible[0] ?? null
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
      const topic = next?.items[target % pageSize]
      if (!topic) return
      setSelectedTopicId(topic.id)
      entryPage.show(topic.id, targetPage)
    } catch {
      setNavigationError(true)
    }
  }

  function selectTopic(topic: Topic) {
    setSelectedTopicId(topic.id)
    if (!wide) entryPage.show(topic.id)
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
    setEditTopicObj(topic)
  }

  const onRowAction = useStableCallback((action: RowAction, topicId: number) => {
    const topic = visible.find((item) => item.id === topicId)
    if (!topic) return
    if (action === 'edit') openEdit(topic)
    else if (action === 'delete') void remove(topic)
    else selectTopic(topic)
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
    if (!ok) return
    deleteTopic.mutate(topic.id, {
      onSuccess: () => {
        if (topic.id === entryPage.entryId) entryPage.close()
      },
    })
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

  const activeFilters = useActiveFilters(entries, labels.data)
  const hasFilters = Boolean(entries.search || activeFilters.length)
  return (
    <div className="notebook-spread library-page space-y-4">
      {entryTopic ? (
        <EntryPageBar
          listName={t('library.myTopics')}
          name={entryTopic.title}
          position={globalIndex + 1}
          total={total}
          busy={isPlaceholderData}
          onBack={entryPage.close}
          onTurn={(direction) => void navigateTopic(direction)}
          onEdit={() => openEdit(entryTopic)}
          onDelete={() => void remove(entryTopic)}
        />
      ) : (
        <NotebookHeading
          title={t('library.myTopics')}
          count={result ? t('topics.resultCount', { n: total }) : null}
          onAdd={() => setAddOpen(true)}
          addLabel={t('topics.add')}
        />
      )}
      {(updateTopic.isError || deleteTopic.isError || saveStatus.isError) && (
        <ErrorNotice>{t('desk.saveError')}</ErrorNotice>
      )}
      {navigationError && <ErrorNotice>{t('desk.loadError')}</ErrorNotice>}
      {transferError && <ErrorNotice>{t('library.exportError')}</ErrorNotice>}
      {importTopics.isError && <ErrorNotice>{t('desk.loadError')}</ErrorNotice>}
      {isLoading ? (
        <PageSkeleton label={t('common.loading')} />
      ) : isError ? (
        <MessageBook art="error" role="alert" text={t('desk.loadError')}>
          <button type="button" className="btn-secondary" onClick={() => void refetch()}>
            {t('insights.retry')}
          </button>
        </MessageBook>
      ) : (
        <div
          className={`open-book is-even library-book${total === 0 ? ' has-message' : ''}${entryTopic ? ' is-entry' : ''}`}
        >
          <section
            className="book-side is-plain"
            aria-label={t('nav.topics')}
            hidden={!!entryTopic}
          >
            <div className="notebook-list-toolbar">
              <SearchField
                value={entries.searchInput}
                onChange={(e) => entries.setSearchInput(e.target.value)}
                placeholder={t('usability.searchTopics')}
                aria-label={t('usability.searchTopics')}
              />
              <EntryListFilters
                list={entries}
                labels={labels.data ?? []}
                activeCount={activeFilters.length}
              />
              <ListMoreMenu
                labelScope="topic"
                exporting={exporting}
                canExport={Boolean(total)}
                onExport={() => void exportCsv()}
                onImport={() => setImportOpen(true)}
              />
            </div>
            <ActiveFilters filters={activeFilters} onClear={entries.clear} />
            <p role="status" className="sr-only">
              {isFetching ? t('library.updating') : t('topics.resultCount', { n: total })}
            </p>
            <LoadingBar
              active={isFetching || exporting}
              label={t('library.updating')}
              delay={500}
            />
            {total === 0 ? (
              <MessageArtwork art={hasFilters ? 'search' : 'topics'} />
            ) : (
              <ul className="notebook-list" data-list-start tabIndex={-1} aria-busy={isFetching}>
                {visible.map((topic) => (
                  <EntryListRow
                    key={topic.id}
                    kind="topic"
                    id={topic.id}
                    name={topic.title}
                    detail={topic.description}
                    selected={topic.id === selectedTopic?.id}
                    menu={wide}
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
                onPage={entries.goToPage}
              />
            )}
          </section>
          <aside
            className="book-page notebook-detail-panel"
            aria-label={t('topics.entry')}
            tabIndex={entryTopic ? -1 : undefined}
          >
            {total === 0 ? (
              <NotebookListEmpty
                message={t(hasFilters ? 'usability.noMatches' : 'topics.empty')}
                add={
                  hasFilters
                    ? undefined
                    : { label: t('quickAdd.firstTopic'), onClick: () => setAddOpen(true) }
                }
                onClear={hasFilters ? entries.clear : undefined}
              />
            ) : selectedTopic ? (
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

      {editTopicObj && (
        <EntryDialog
          form
          title={t('topics.editTitle')}
          entryKey={editTopicObj.id}
          busy={updateTopic.isPending}
          onClose={() => setEditTopicObj(null)}
          footer={
            <EntryFormActions
              formId="topic-edit-form"
              submitting={updateTopic.isPending}
              submitLabel={t('common.save')}
              submittingLabel={t('common.saving')}
              onCancel={() => setEditTopicObj(null)}
            />
          }
        >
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
        </EntryDialog>
      )}

      {addOpen && course && (
        <QuickAddPanel kind="topic" course={course} onClose={() => setAddOpen(false)} />
      )}
    </div>
  )
}
