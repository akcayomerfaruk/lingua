import { NotebookMessage } from '../components/NotebookMessage'
import { EntryRowActions, EntryStatusMenu } from '../components/EntryRowActions'
import {
  NotebookHeading,
  ListMoreMenu,
  NotebookListEmpty,
  FilterChip,
  FilterMenu,
  FilterSection,
  ActiveFilters,
  type ActiveFilter,
} from '../components/NotebookListControls'
import SearchField from '../components/SearchField'
import { ListPagination } from '../components/ListPagination'
import { memo, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { wordsApi, type WordInput, type WordQuery } from '../api/words'
import { useConfirm } from '../hooks/useConfirm'
import { ImportWordsModal } from '../components/ImportWordsModal'
import { labelColor } from '../components/labelColors'
import { LoadingBar, PageSkeleton } from '../components/LoadingBar'
import { SpeakButton } from '../components/SpeakButton'
import { EntrySaveError } from '../components/EntrySaveError'
import { WordForm } from '../components/WordForm'
import { QuickAddPanel } from '../components/QuickAddPanel'
import { WordPreviewDrawer } from '../components/WordPreviewDrawer'
import { WordNotebookDetail } from '../components/NotebookDetail'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useLabels } from '../hooks/useLabels'
import { useStableCallback } from '../hooks/useStableCallback'
import { LIST_START } from '../lib/scrollHistory'
import {
  useDeleteWord,
  usePendingWordStatuses,
  useSetWordStatus,
  useUpdateWord,
  useWordDetail,
  wordDetailKey,
  useWordPage,
  wordPageQueryOptions,
} from '../hooks/useWords'
import { downloadCsv, toCsv } from '../lib/csv'
import { buildWordCsvSchema } from '../lib/wordCsvSchema'
import type { Label, LearningStatus, Word, WordLevel, WordListItem, WordSort } from '../types'
import { ErrorNotice } from '../components/ErrorNotice'

const LEARNING_STATUSES: LearningStatus[] = ['new', 'learning', 'reviewing', 'learned']
const WORD_LEVELS: WordLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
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
const SORT_OPTIONS: WordSort[] = [
  'created_asc',
  'created_desc',
  'term_asc',
  'term_desc',
  'level_asc',
  'level_desc',
]
const PAGE_SIZES = [5, 10, 25, 50, 100] as const
type PageSize = (typeof PAGE_SIZES)[number]
const PAGE_SIZE_KEY = 'lingua.words.pageSize'

function readPageSize(): PageSize {
  const stored = Number(localStorage.getItem(PAGE_SIZE_KEY))
  return PAGE_SIZES.includes(stored as PageSize) ? (stored as PageSize) : 10
}

function positiveInt(value: string | null, fallback: number): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function validSort(value: string | null): WordSort {
  return SORT_OPTIONS.includes(value as WordSort) ? (value as WordSort) : 'created_asc'
}

function selectedOptions<T extends string>(
  params: URLSearchParams,
  key: string,
  allowed: readonly T[],
): T[] {
  const selected = new Set(params.getAll(key))
  return allowed.filter((value) => selected.has(value))
}

const LEVEL_ORDER = new Map(WORD_LEVELS.map((level, index) => [level, index]))

function sortFullWords(words: Word[], sort: WordSort): Word[] {
  const byDate = (a: Word, b: Word) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  const byLevel = (a: Word, b: Word) =>
    (a.level ? (LEVEL_ORDER.get(a.level) ?? 999) : 999) -
    (b.level ? (LEVEL_ORDER.get(b.level) ?? 999) : 999)
  return [...words].sort((a, b) => {
    switch (sort) {
      case 'created_desc':
        return byDate(b, a) || b.id - a.id
      case 'term_asc':
        return a.term.localeCompare(b.term) || a.id - b.id
      case 'term_desc':
        return b.term.localeCompare(a.term) || b.id - a.id
      case 'level_asc':
        return byLevel(a, b) || a.term.localeCompare(b.term) || a.id - b.id
      case 'level_desc':
        return byLevel(b, a) || a.term.localeCompare(b.term) || a.id - b.id
      case 'created_asc':
      default:
        return byDate(a, b) || a.id - b.id
    }
  })
}

export function WordsPage() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const languageId = useLanguageId()
  const course = useCurrentCourse()
  const [notebookWordId, setNotebookWordId] = useState<number | null>(null)
  const nativeLang = course?.native_language ?? null
  const helperLangs = course?.helper_languages ?? []
  const targetLang = course?.target_language ?? null
  const meaningLangs = nativeLang ? [nativeLang, ...helperLangs] : []
  const [searchParams, setSearchParams] = useSearchParams()

  const search = searchParams.get('search') ?? ''
  const { statusFilters, levelFilters, posFilters, labelFilters } = useMemo(
    () => ({
      statusFilters: selectedOptions(searchParams, 'status', LEARNING_STATUSES),
      levelFilters: selectedOptions(searchParams, 'level', WORD_LEVELS),
      posFilters: [
        ...selectedOptions(searchParams, 'pos', PARTS_OF_SPEECH),
        ...[...new Set(searchParams.getAll('pos').filter(Boolean))]
          .filter((value) => !PARTS_OF_SPEECH.includes(value as (typeof PARTS_OF_SPEECH)[number]))
          .sort(),
      ],
      labelFilters: [
        ...new Set(
          searchParams
            .getAll('label')
            .map(Number)
            .filter((id) => Number.isInteger(id) && id > 0),
        ),
      ].sort((a, b) => a - b),
    }),
    [searchParams],
  )
  const sortKey = validSort(searchParams.get('sort'))
  const page = positiveInt(searchParams.get('page'), 1)

  const [searchState, setSearchState] = useState({ urlSearch: search, input: search })
  if (searchState.urlSearch !== search) {
    setSearchState({ urlSearch: search, input: search })
  }
  const searchInput = searchState.urlSearch === search ? searchState.input : search
  function setSearchInput(value: string) {
    setSearchState({ urlSearch: search, input: value })
  }
  const [pageSize, setPageSize] = useState<PageSize>(readPageSize)
  const [addOpen, setAddOpen] = useState(searchParams.get('add') === '1')
  const [importOpen, setImportOpen] = useState(false)
  const [detailWordId, setDetailWordId] = useState<number | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [drawerMode, setDrawerMode] = useState<'preview' | 'edit'>('preview')
  const [previewNavigating, setPreviewNavigating] = useState(false)
  const [formRevision, setFormRevision] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)

  useEffect(() => {
    if (searchInput.trim() === search) return
    const timer = window.setTimeout(() => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          const value = searchInput.trim()
          if (value) next.set('search', value)
          else next.delete('search')
          next.set('page', '1')
          return next
        },
        { replace: true },
      )
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, searchInput, setSearchParams])

  const filters = useMemo<WordQuery>(
    () => ({
      ...(search ? { search } : {}),
      ...(labelFilters.length ? { label_ids: labelFilters } : {}),
      ...(statusFilters.length ? { statuses: statusFilters } : {}),
      ...(levelFilters.length ? { levels: levelFilters } : {}),
      ...(posFilters.length ? { parts_of_speech: posFilters } : {}),
    }),
    [search, labelFilters, statusFilters, levelFilters, posFilters],
  )
  const currentPageQuery = {
    ...filters,
    page,
    page_size: pageSize,
    sort: sortKey,
  } as const
  const pageQuery = useWordPage(languageId, currentPageQuery)
  const detailQuery = useWordDetail(languageId, detailWordId)
  const { data: labels } = useLabels(languageId)
  const allLabels = labels ?? []
  const labelOrder = new Map(allLabels.map((label, index) => [label.id, index]))
  const orderedLabelFilters = [...labelFilters].sort(
    (a, b) =>
      (labelOrder.get(a) ?? Number.MAX_SAFE_INTEGER) -
        (labelOrder.get(b) ?? Number.MAX_SAFE_INTEGER) || a - b,
  )
  const data = pageQuery.data
  const items = data?.items ?? []
  // While the next page loads, the cards of the previous one keep their own numbers.
  const listPage = data?.page ?? page
  const notebookId = items.find((item) => item.id === notebookWordId)?.id ?? items[0]?.id ?? null
  const notebookQuery = useWordDetail(languageId, notebookId)

  const updateWord = useUpdateWord(languageId)
  const deleteWord = useDeleteWord(languageId)
  const setStatus = useSetWordStatus(languageId)
  const pendingStatuses = usePendingWordStatuses(languageId)

  useEffect(() => {
    if (!data) return
    const nextPage =
      data.total_pages > 0 && page > data.total_pages
        ? data.total_pages
        : data.total_pages === 0 && page !== 1
          ? 1
          : null
    if (nextPage === null) return
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('page', String(nextPage))
        return next
      },
      { replace: true },
    )
  }, [data, page, setSearchParams])

  // Filters and sorting replace the address, so Back leaves the list instead of undoing them one by one.
  function setSort(value: WordSort) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('sort', value)
        next.set('page', '1')
        return next
      },
      { replace: true },
    )
  }

  function goToPage(value: number, replace = false) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('page', String(value))
        return next
      },
      { replace, state: LIST_START },
    )
  }

  function toggleUrlValue(key: string, value: string | null) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        const selected = [...new Set(current.getAll(key))]
        next.delete(key)
        if (value !== null) {
          const values = selected.includes(value)
            ? selected.filter((item) => item !== value)
            : [...selected, value]
          values.forEach((item) => next.append(key, item))
        }
        next.set('page', '1')
        return next
      },
      { replace: true },
    )
  }

  /** The meaning in the notebook's own language. */
  function meaningIn(meanings?: { language_id: number; value: string | null }[]) {
    return meanings?.find((item) => item.language_id === nativeLang?.id)?.value
  }

  function update(input: WordInput) {
    if (detailWordId == null) return
    updateWord.mutate(
      { wordId: detailWordId, data: input },
      { onSuccess: () => setDrawerMode('preview') },
    )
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
        if (detailWordId === wordId) {
          setPreviewOpen(false)
          setDetailWordId(null)
        }
      },
    })
  }

  function openPreview(wordId: number) {
    setNotebookWordId(wordId)
    setDrawerMode('preview')
    setDetailWordId(wordId)
    if (!window.matchMedia('(min-width: 60rem)').matches) setPreviewOpen(true)
  }

  async function reloadEdited() {
    await detailQuery.refetch()
    updateWord.reset()
    setFormRevision((value) => value + 1)
  }

  const onRowAction = useStableCallback((action: RowAction, word: WordListItem) => {
    if (action === 'edit') openEdit(word.id)
    else if (action === 'delete') void remove(word.id, word.term, word.primary_meaning)
    else openPreview(word.id)
    if (action === 'view') setPreviewOpen(true)
  })
  const onRowStatus = useStableCallback((wordId: number, status: LearningStatus) =>
    setStatus.mutate({ wordId, status }),
  )

  function openEdit(wordId: number) {
    updateWord.reset()
    // A copy loaded earlier may be outdated; the form must start from the current record.
    queryClient.removeQueries({ queryKey: wordDetailKey(languageId, wordId), type: 'inactive' })
    setDrawerMode('edit')
    setDetailWordId(wordId)
    setPreviewOpen(true)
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
      const words = sortFullWords(await wordsApi.list(languageId, filters), sortKey)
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
        `lingua-${course?.code ?? 'words'}-words-${date}.csv`,
        toCsv([schema.headers, ...rows]),
      )
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  function changePageSize(nextSize: PageSize) {
    const firstVisibleIndex = (page - 1) * pageSize
    const nextPage = Math.floor(firstVisibleIndex / nextSize) + 1
    setPageSize(nextSize)
    localStorage.setItem(PAGE_SIZE_KEY, String(nextSize))
    goToPage(nextPage, true)
  }

  const selectedIndex = items.findIndex((item) => item.id === detailWordId)
  const hasPreviousPreview = selectedIndex > 0 || page > 1
  const hasNextPreview =
    selectedIndex >= 0 && (selectedIndex < items.length - 1 || page < (data?.total_pages ?? 0))

  useEffect(() => {
    if (!previewOpen || drawerMode !== 'preview' || !data || pageQuery.isPlaceholderData) return
    const adjacentPages = [page - 1, page + 1].filter(
      (candidate) => candidate >= 1 && candidate <= data.total_pages,
    )
    for (const adjacentPage of adjacentPages) {
      queryClient.prefetchQuery(
        wordPageQueryOptions(languageId, {
          ...filters,
          page: adjacentPage,
          page_size: pageSize,
          sort: sortKey,
        }),
      )
    }
  }, [
    data,
    drawerMode,
    filters,
    languageId,
    page,
    pageQuery.isPlaceholderData,
    pageSize,
    previewOpen,
    queryClient,
    sortKey,
  ])

  async function navigatePreview(direction: -1 | 1) {
    if (previewNavigating || selectedIndex < 0 || !data) return
    const localTarget = items[selectedIndex + direction]
    if (localTarget) {
      setDetailWordId(localTarget.id)
      return
    }

    const targetPage = page + direction
    if (targetPage < 1 || targetPage > data.total_pages) return
    setPreviewNavigating(true)
    try {
      const targetData = await queryClient.fetchQuery(
        wordPageQueryOptions(languageId, {
          ...filters,
          page: targetPage,
          page_size: pageSize,
          sort: sortKey,
        }),
      )
      const targetWord =
        direction === 1 ? targetData.items[0] : targetData.items[targetData.items.length - 1]
      if (!targetWord) return
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.set('page', String(targetPage))
          return next
        },
        { replace: true },
      )
      setDetailWordId(targetWord.id)
    } finally {
      setPreviewNavigating(false)
    }
  }

  const activeFilters: ActiveFilter[] = [
    ...LEARNING_STATUSES.filter((status) => statusFilters.includes(status)).map((status) => ({
      key: status,
      field: t('words.sortOptions.status'),
      value: t(`learning.${status}`),
      clear: () => toggleUrlValue('status', status),
    })),
    ...levelFilters.map((level) => ({
      key: level,
      field: t('words.fields.level'),
      value: level,
      clear: () => toggleUrlValue('level', level),
    })),
    ...posFilters.map((position) => ({
      key: position,
      field: t('words.fields.part_of_speech'),
      value: t(`words.partsOfSpeech.${position}`, { defaultValue: position }),
      clear: () => toggleUrlValue('pos', position),
    })),
    ...orderedLabelFilters.map((id) => ({
      key: `label-${id}`,
      field: t('nav.labels'),
      value: allLabels.find((label) => label.id === id)?.name ?? String(id),
      clear: () => toggleUrlValue('label', String(id)),
    })),
  ]
  const hasFilters = Boolean(search || activeFilters.length)
  function clearFilters() {
    setSearchInput('')
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const key of ['search', 'status', 'level', 'pos', 'label', 'page']) next.delete(key)
        return next
      },
      { replace: true },
    )
  }
  return (
    <div className="notebook-spread library-page space-y-4">
      <NotebookHeading
        title={t('notebook.words')}
        count={data ? t('words.resultCount', { n: data.total }) : null}
        onAdd={() => setAddOpen(true)}
        addLabel={t('words.add')}
      />
      <div className="open-book is-even library-book">
        <section className="book-side is-plain" aria-label={t('nav.words')}>
          <div className="notebook-list-toolbar">
            <SearchField
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t('words.searchPlaceholder')}
              aria-label={t('words.searchPlaceholder')}
            />
            <FilterMenu
              activeCount={activeFilters.length}
              statuses={statusFilters}
              onStatus={(status) => toggleUrlValue('status', status)}
              sort={sortKey}
              sortOptions={SORT_OPTIONS}
              onSort={setSort}
            >
              <WordFilterSections
                labels={allLabels}
                levelFilters={levelFilters}
                posFilters={posFilters}
                labelFilters={labelFilters}
                onLevel={(value) => toggleUrlValue('level', value)}
                onPos={(value) => toggleUrlValue('pos', value)}
                onLabel={(value) => toggleUrlValue('label', value == null ? null : String(value))}
              />
            </FilterMenu>
            <ListMoreMenu
              labelScope="word"
              exporting={exporting}
              canExport={Boolean(data?.total)}
              onExport={() => void exportCsv()}
              onImport={() => setImportOpen(true)}
            />
          </div>
          <ActiveFilters filters={activeFilters} onClear={clearFilters} />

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
          <LoadingBar active={pageQuery.isFetching || exporting} label={t('common.loading')} />

          {pageQuery.isLoading ? (
            <PageSkeleton />
          ) : pageQuery.isError ? (
            <NotebookMessage art="error" role="alert" text={t('desk.loadError')}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void pageQuery.refetch()}
              >
                {t('insights.retry')}
              </button>
            </NotebookMessage>
          ) : items.length === 0 ? (
            <NotebookListEmpty
              icon={hasFilters ? 'search' : 'words'}
              message={t(hasFilters ? 'words.noResults' : 'words.empty')}
              add={
                hasFilters
                  ? undefined
                  : { label: t('quickAdd.firstWord'), onClick: () => setAddOpen(true) }
              }
              onClear={hasFilters ? clearFilters : undefined}
            />
          ) : (
            <ul
              className={`notebook-list ${pageQuery.isPlaceholderData ? 'is-stale' : ''}`}
              data-list-start
              tabIndex={-1}
              aria-busy={pageQuery.isFetching}
            >
              {items.map((word) => (
                <WordListRow
                  key={word.id}
                  word={word}
                  selected={word.id === notebookId}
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
              onPage={goToPage}
              onPageSize={changePageSize}
            />
          )}
        </section>
        <aside className="book-page notebook-detail-panel" aria-label={t('notebook.entry')}>
          <LoadingBar active={notebookQuery.isFetching} label={t('common.loading')} />
          {notebookQuery.isError ? (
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
          )}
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

      {previewOpen && (
        <WordPreviewDrawer
          word={detailQuery.data}
          loading={detailQuery.isLoading}
          mode={drawerMode}
          navigating={previewNavigating}
          editContent={
            detailQuery.data && nativeLang && targetLang ? (
              <>
                <EntrySaveError
                  error={updateWord.error}
                  mine={{
                    title: updateWord.variables?.data.term ?? '',
                    detail: meaningIn(updateWord.variables?.data.meanings),
                  }}
                  loadSaved={() =>
                    wordsApi.get(languageId, detailQuery.data!.id).then((word) => ({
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
                  bare
                  formId="word-drawer-edit-form"
                  hideActions
                  initial={detailQuery.data}
                  courseId={languageId}
                  nativeLang={nativeLang}
                  helperLangs={helperLangs}
                  targetLang={targetLang}
                  submitLabel={t('common.save')}
                  submitting={updateWord.isPending}
                  onSubmit={update}
                />
              </>
            ) : undefined
          }
          editFormId="word-drawer-edit-form"
          editSubmitting={updateWord.isPending}
          langCode={targetLang?.code}
          meaningLangs={meaningLangs}
          targetLang={targetLang ?? undefined}
          position={selectedIndex >= 0 ? (page - 1) * pageSize + selectedIndex + 1 : undefined}
          total={data?.total}
          hasPrevious={hasPreviousPreview}
          hasNext={hasNextPreview}
          onPrevious={() => navigatePreview(-1)}
          onNext={() => navigatePreview(1)}
          onEdit={() => setDrawerMode('edit')}
          onCancelEdit={() => setDrawerMode('preview')}
          onDelete={() =>
            detailQuery.data &&
            void remove(
              detailQuery.data.id,
              detailQuery.data.term,
              meaningIn(detailQuery.data.meanings),
            )
          }
          onClose={() => {
            setPreviewOpen(false)
            setDrawerMode('preview')
          }}
        />
      )}
    </div>
  )
}

type RowAction = 'preview' | 'view' | 'edit' | 'delete'

const WordListRow = memo(function WordListRow({
  word,
  status,
  selected,
  langCode,
  onAction,
  onSetStatus,
}: {
  word: WordListItem
  status: LearningStatus
  selected: boolean
  langCode?: string
  onAction: (action: RowAction, word: WordListItem) => void
  onSetStatus: (wordId: number, status: LearningStatus) => void
}) {
  return (
    <li
      className={`notebook-entry-card cursor-pointer ${selected ? 'is-selected' : ''}`}
      onClick={() => onAction('preview', word)}
    >
      <div className="notebook-row-heading">
        <button
          type="button"
          className="notebook-row-term notebook-row-select"
          aria-pressed={selected}
          onClick={(event) => {
            event.stopPropagation()
            onAction('preview', word)
          }}
        >
          {word.term}
        </button>
        {langCode && (
          <SpeakButton text={word.term} langCode={langCode} variant="compact" slow={false} />
        )}
      </div>
      <p>{word.primary_meaning || '—'}</p>
      <EntryStatusMenu
        kind="word"
        status={status}
        name={word.term}
        onChange={(next) => onSetStatus(word.id, next)}
      />
      <EntryRowActions
        name={word.term}
        onView={() => onAction('view', word)}
        onEdit={() => onAction('edit', word)}
        onDelete={() => onAction('delete', word)}
      />
    </li>
  )
})

function WordFilterSections({
  labels,
  levelFilters,
  posFilters,
  labelFilters,
  onLevel,
  onPos,
  onLabel,
}: {
  labels: Label[]
  levelFilters: WordLevel[]
  posFilters: string[]
  labelFilters: number[]
  onLevel: (level: WordLevel | null) => void
  onPos: (position: string | null) => void
  onLabel: (labelId: number | null) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <FilterSection title={t('words.fields.level')}>
        <FilterChip active={levelFilters.length === 0} onClick={() => onLevel(null)}>
          {t('learning.all')}
        </FilterChip>
        {WORD_LEVELS.map((level) => (
          <FilterChip
            key={level}
            active={levelFilters.includes(level)}
            onClick={() => onLevel(level)}
          >
            {level}
          </FilterChip>
        ))}
      </FilterSection>
      <FilterSection title={t('words.fields.part_of_speech')}>
        <FilterChip active={posFilters.length === 0} onClick={() => onPos(null)}>
          {t('learning.all')}
        </FilterChip>
        {PARTS_OF_SPEECH.map((position) => (
          <FilterChip
            key={position}
            active={posFilters.includes(position)}
            onClick={() => onPos(position)}
          >
            {t(`words.partsOfSpeech.${position}`)}
          </FilterChip>
        ))}
      </FilterSection>
      <FilterSection title={t('labels.filterByLabel')}>
        <FilterChip active={labelFilters.length === 0} onClick={() => onLabel(null)}>
          {t('labels.all')}
        </FilterChip>
        {labels.map((label) => (
          <FilterChip
            key={label.id}
            active={labelFilters.includes(label.id)}
            color={labelColor(label.color)}
            onClick={() => onLabel(label.id)}
          >
            {label.name}
          </FilterChip>
        ))}
      </FilterSection>
    </>
  )
}
