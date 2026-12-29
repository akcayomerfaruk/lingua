import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { wordsApi, type WordInput, type WordQuery } from '../api/words'
import { EntryListFilters } from '../components/EntryListFilters'
import { EntryListRow, type RowAction } from '../components/EntryListRow'
import { EntryPageBar } from '../components/EntryPageBar'
import { EntrySaveError } from '../components/EntrySaveError'
import { ErrorNotice } from '../components/ErrorNotice'
import { ImportWordsModal } from '../components/ImportWordsModal'
import { ListPagination } from '../components/ListPagination'
import { LoadingBar, PageSkeleton } from '../components/LoadingBar'
import { WordNotebookDetail } from '../components/NotebookDetail'
import {
  ActiveFilters,
  ListMoreMenu,
  NotebookHeading,
  NotebookListEmpty,
} from '../components/NotebookListControls'
import { MessageArtwork, MessageCopy } from '../components/NotebookMessage'
import { QuickAddPanel } from '../components/QuickAddPanel'
import SearchField from '../components/SearchField'
import { WordEditDialog } from '../components/WordEditDialog'
import { WordForm } from '../components/WordForm'
import { useActiveFilters } from '../hooks/useActiveFilters'
import { useConfirm } from '../hooks/useConfirm'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { useEntryListQuery } from '../hooks/useEntryListQuery'
import { useEntryPage } from '../hooks/useEntryPage'
import { useLabels } from '../hooks/useLabels'
import { useStableCallback } from '../hooks/useStableCallback'
import { useWideScreen } from '../hooks/useWideScreen'
import {
  useDeleteWord,
  usePendingWordStatuses,
  useSetWordStatus,
  useUpdateWord,
  useWordDetail,
  useWordPage,
  wordDetailKey,
  wordPageQueryOptions,
} from '../hooks/useWords'
import { downloadCsv, toCsv } from '../lib/csv'
import { sortWords } from '../lib/sortWords'
import { buildWordCsvSchema } from '../lib/wordCsvSchema'
import type { LearningStatus } from '../types'

export function WordsPage() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const languageId = useLanguageId()
  const course = useCurrentCourse()
  const [notebookWordId, setNotebookWordId] = useState<number | null>(null)
  const wide = useWideScreen()
  const entry = useEntryPage()
  const nativeLang = course?.native_language ?? null
  const helperLangs = course?.helper_languages ?? []
  const targetLang = course?.target_language ?? null
  const meaningLangs = nativeLang ? [nativeLang, ...helperLangs] : []
  const list = useEntryListQuery('words')
  const { page, pageSize } = list
  const [addOpen, setAddOpen] = useState(
    () => new URLSearchParams(window.location.search).get('add') === '1',
  )
  const [importOpen, setImportOpen] = useState(false)
  const [editWordId, setEditWordId] = useState<number | null>(null)
  const [turning, setTurning] = useState(false)
  const [formRevision, setFormRevision] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)

  const { search, labelIds, statuses, levels, parts, sort } = list
  const filters = useMemo<WordQuery>(
    () => ({
      ...(search && { search }),
      ...(labelIds.length && { label_ids: labelIds }),
      ...(statuses.length && { statuses }),
      ...(levels.length && { levels }),
      ...(parts.length && { parts_of_speech: parts }),
    }),
    [search, labelIds, statuses, levels, parts],
  )
  const pageOptions = useCallback(
    (number: number) => ({ ...filters, page: number, page_size: pageSize, sort }),
    [filters, pageSize, sort],
  )
  const pageQuery = useWordPage(languageId, pageOptions(page))
  const editQuery = useWordDetail(languageId, editWordId)
  const { data: labels } = useLabels(languageId)
  const data = pageQuery.data
  const items = data?.items ?? []
  // While the next page loads, the cards of the previous one keep their own numbers.
  const listPage = data?.page ?? page
  const notebookId =
    entry.entryId ?? items.find((item) => item.id === notebookWordId)?.id ?? items[0]?.id ?? null
  const notebookQuery = useWordDetail(languageId, notebookId, wide)

  const updateWord = useUpdateWord(languageId)
  const deleteWord = useDeleteWord(languageId)
  const setStatus = useSetWordStatus(languageId)
  const pendingStatuses = usePendingWordStatuses(languageId)

  const { stayWithin } = list
  const totalPages = data?.total_pages
  useEffect(() => {
    if (totalPages !== undefined) stayWithin(totalPages)
  }, [stayWithin, totalPages])

  /** The meaning in the notebook's own language. */
  function meaningIn(meanings?: { language_id: number; value: string | null }[]) {
    return meanings?.find((item) => item.language_id === nativeLang?.id)?.value
  }

  function update(input: WordInput) {
    if (editWordId == null) return
    updateWord.mutate({ wordId: editWordId, data: input }, { onSuccess: () => setEditWordId(null) })
  }

  async function remove(wordId: number, name: string, detail?: string | null) {
    const ok = await confirm({
      message: t('words.deleteConfirm', { name }),
      kind: 'delete',
      entry: { title: name, detail },
    })
    if (!ok) return
    deleteWord.mutate(wordId, {
      onSuccess: () => {
        if (entry.entryId === wordId) entry.close()
      },
    })
  }

  function selectWord(wordId: number) {
    setNotebookWordId(wordId)
    if (!wide) entry.show(wordId)
  }

  async function reloadEdited() {
    await editQuery.refetch()
    updateWord.reset()
    setFormRevision((value) => value + 1)
  }

  const onRowAction = useStableCallback((action: RowAction, wordId: number) => {
    const word = items.find((item) => item.id === wordId)
    if (action === 'edit') openEdit(wordId)
    else if (action === 'select') selectWord(wordId)
    else if (word) void remove(wordId, word.term, word.primary_meaning)
  })
  const onRowStatus = useStableCallback((wordId: number, status: LearningStatus) =>
    setStatus.mutate({ wordId, status }),
  )

  function openEdit(wordId: number) {
    updateWord.reset()
    // A copy loaded earlier may be outdated; the form must start from the current record.
    queryClient.removeQueries({ queryKey: wordDetailKey(languageId, wordId), type: 'inactive' })
    // The page beside the list shows the same word once the form is closed.
    setNotebookWordId(wordId)
    setEditWordId(wordId)
  }

  async function exportCsv() {
    if (!data?.total || !nativeLang || !targetLang) return
    const ok = await confirm({
      title: t('library.exportWords'),
      message: t('words.exportConfirm', { n: data.total }),
    })
    if (!ok) return
    setExportError(false)
    setExporting(true)
    try {
      const words = sortWords(await wordsApi.list(languageId, filters), sort)
      const schema = buildWordCsvSchema(t, nativeLang, helperLangs, targetLang)
      const rows = words.map((word) => {
        const meaningCells = schema.meaningLangs.map(
          (language) =>
            word.meanings.find((meaning) => meaning.language_id === language.id)?.value ?? '',
        )
        return [
          word.term,
          word.part_of_speech,
          word.level,
          word.phonetic,
          word.phonetic_native,
          word.pronunciation_note_native,
          ...meaningCells,
          word.definition_target,
          word.synonyms,
          word.antonyms,
          word.word_family,
          word.example_sentence,
          word.example_translation,
        ].map((value) => value ?? '')
      })
      const date = new Date().toISOString().slice(0, 10)
      downloadCsv(
        `vocafolio-${course?.code ?? 'words'}-words-${date}.csv`,
        toCsv([schema.headers, ...rows]),
      )
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  const selectedIndex = items.findIndex((item) => item.id === entry.entryId)

  useEffect(() => {
    if (!entry.entryId || !data || pageQuery.isPlaceholderData) return
    const adjacentPages = [page - 1, page + 1].filter(
      (candidate) => candidate >= 1 && candidate <= data.total_pages,
    )
    for (const adjacentPage of adjacentPages) {
      queryClient.prefetchQuery(wordPageQueryOptions(languageId, pageOptions(adjacentPage)))
    }
  }, [data, entry.entryId, languageId, page, pageOptions, pageQuery.isPlaceholderData, queryClient])

  function turnTo(wordId: number, targetPage?: number) {
    setNotebookWordId(wordId)
    entry.show(wordId, targetPage)
  }

  async function turnPage(direction: -1 | 1) {
    if (turning || selectedIndex < 0 || !data) return
    const localTarget = items[selectedIndex + direction]
    if (localTarget) {
      turnTo(localTarget.id)
      return
    }

    const targetPage = page + direction
    if (targetPage < 1 || targetPage > data.total_pages) return
    setTurning(true)
    try {
      const targetData = await queryClient.fetchQuery(
        wordPageQueryOptions(languageId, pageOptions(targetPage)),
      )
      const targetWord =
        direction === 1 ? targetData.items[0] : targetData.items[targetData.items.length - 1]
      if (!targetWord) return
      turnTo(targetWord.id, targetPage)
    } finally {
      setTurning(false)
    }
  }

  const activeFilters = useActiveFilters(list, labels)
  const hasFilters = Boolean(search || activeFilters.length)
  // Takes the place of the chosen word when there is none to choose.
  const message = pageQuery.isError ? (
    <MessageCopy role="alert" text={t('desk.loadError')}>
      <button type="button" className="btn-secondary" onClick={() => void pageQuery.refetch()}>
        {t('insights.retry')}
      </button>
    </MessageCopy>
  ) : data && items.length === 0 ? (
    <NotebookListEmpty
      message={t(hasFilters ? 'words.noResults' : 'words.empty')}
      add={
        hasFilters ? undefined : { label: t('quickAdd.firstWord'), onClick: () => setAddOpen(true) }
      }
      onClear={hasFilters ? list.clear : undefined}
    />
  ) : null
  return (
    <div className="notebook-spread library-page space-y-4">
      {entry.entryId ? (
        <EntryPageBar
          listName={t('notebook.words')}
          name={notebookQuery.data?.term}
          position={selectedIndex >= 0 ? (listPage - 1) * pageSize + selectedIndex + 1 : 0}
          total={data?.total ?? 0}
          busy={turning}
          onBack={entry.close}
          onTurn={(direction) => void turnPage(direction)}
          onEdit={() => openEdit(entry.entryId!)}
          onDelete={() =>
            notebookQuery.data &&
            void remove(
              notebookQuery.data.id,
              notebookQuery.data.term,
              meaningIn(notebookQuery.data.meanings),
            )
          }
        />
      ) : (
        <NotebookHeading
          title={t('notebook.words')}
          count={data ? t('words.resultCount', { n: data.total }) : null}
          onAdd={() => setAddOpen(true)}
          addLabel={t('words.add')}
        />
      )}
      <div
        className={`open-book is-even library-book${message && !entry.entryId ? ' has-message' : ''}${entry.entryId ? ' is-entry' : ''}`}
      >
        <section
          className="book-side is-plain"
          aria-label={t('nav.words')}
          hidden={entry.entryId !== null}
        >
          <div className="notebook-list-toolbar">
            <SearchField
              value={list.searchInput}
              onChange={(event) => list.setSearchInput(event.target.value)}
              placeholder={t('words.searchPlaceholder')}
              aria-label={t('words.searchPlaceholder')}
            />
            <EntryListFilters
              list={list}
              labels={labels ?? []}
              activeCount={activeFilters.length}
              parts
            />
            <ListMoreMenu
              labelScope="word"
              exporting={exporting}
              canExport={Boolean(data?.total)}
              onExport={() => void exportCsv()}
              onImport={() => setImportOpen(true)}
            />
          </div>
          <ActiveFilters filters={activeFilters} onClear={list.clear} />

          {(setStatus.isError || deleteWord.isError) && (
            <ErrorNotice>{t('desk.saveError')}</ErrorNotice>
          )}
          {exportError && <ErrorNotice>{t('library.exportError')}</ErrorNotice>}
          <p className="sr-only" role="status">
            {pageQuery.isFetching
              ? t('library.updating')
              : data
                ? t('words.resultCount', { n: data.total })
                : ''}
          </p>
          <LoadingBar
            active={pageQuery.isFetching || exporting}
            label={t('common.loading')}
            delay={500}
          />

          {pageQuery.isLoading ? (
            <PageSkeleton />
          ) : pageQuery.isError ? (
            <MessageArtwork art="error" />
          ) : items.length === 0 ? (
            <MessageArtwork art={hasFilters ? 'search' : 'words'} />
          ) : (
            <ul
              className="notebook-list"
              data-list-start
              tabIndex={-1}
              aria-busy={pageQuery.isFetching}
            >
              {items.map((word) => (
                <EntryListRow
                  key={word.id}
                  kind="word"
                  id={word.id}
                  name={word.term}
                  detail={word.primary_meaning}
                  selected={word.id === notebookId}
                  menu={wide}
                  langCode={targetLang?.code}
                  status={pendingStatuses.get(word.id) ?? word.learning_status}
                  onAction={onRowAction}
                  onSetStatus={onRowStatus}
                />
              ))}
            </ul>
          )}

          {data && data.total > 0 && (
            <ListPagination
              kind="words"
              page={page}
              shownPage={listPage}
              pageSize={pageSize}
              total={data.total}
              totalPages={data.total_pages}
              onPage={list.goToPage}
            />
          )}
        </section>
        <aside
          className="book-page notebook-detail-panel"
          aria-label={t('notebook.entry')}
          tabIndex={entry.entryId ? -1 : undefined}
        >
          <LoadingBar active={notebookQuery.isFetching} label={t('common.loading')} delay={500} />
          {(!entry.entryId && message) ||
            (notebookQuery.isError ? (
              <ErrorNotice>{t('common.error')}</ErrorNotice>
            ) : notebookQuery.data ? (
              <WordNotebookDetail
                key={notebookQuery.data.id}
                word={notebookQuery.data}
                meaningLangs={meaningLangs}
                targetLang={targetLang ?? undefined}
                onEdit={() => openEdit(notebookQuery.data!.id)}
              />
            ) : (
              <p className="py-8 text-sm text-slate-500">{t('notebook.selectHint')}</p>
            ))}
        </aside>
      </div>

      {addOpen && course && (
        <QuickAddPanel kind="word" course={course} onClose={() => setAddOpen(false)} />
      )}

      {importOpen && (
        <ImportWordsModal
          courseId={languageId}
          nativeLang={nativeLang}
          helperLangs={helperLangs}
          targetLang={targetLang}
          onClose={() => setImportOpen(false)}
        />
      )}

      {editWordId !== null && (
        <WordEditDialog
          wordId={editWordId}
          formId="word-edit-form"
          submitting={updateWord.isPending}
          onClose={() => setEditWordId(null)}
        >
          {editQuery.data && nativeLang && targetLang && (
            <>
              <EntrySaveError
                error={updateWord.error}
                mine={{
                  title: updateWord.variables?.data.term ?? '',
                  detail: meaningIn(updateWord.variables?.data.meanings),
                }}
                loadSaved={() =>
                  wordsApi.get(languageId, editQuery.data!.id).then((word) => ({
                    title: word.term,
                    detail: meaningIn(word.meanings),
                    version: word.version,
                  }))
                }
                onKeepMine={(version) =>
                  update({ ...(updateWord.variables!.data as WordInput), version })
                }
                onReload={() => void reloadEdited()}
              />
              <WordForm
                key={formRevision}
                formId="word-edit-form"
                initial={editQuery.data}
                courseId={languageId}
                nativeLang={nativeLang}
                helperLangs={helperLangs}
                targetLang={targetLang}
                onSubmit={update}
              />
            </>
          )}
        </WordEditDialog>
      )}
    </div>
  )
}
