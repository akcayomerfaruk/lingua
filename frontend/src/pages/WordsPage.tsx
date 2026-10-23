import { NotebookHeading, FilterChip, ActiveFilterChip, TransferIcon } from '../components/NotebookListControls'
import SearchField from '../components/SearchField'
import { ListPagination } from '../components/ListPagination'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { wordsApi, type WordInput, type WordQuery } from '../api/words'
import { useConfirm } from '../hooks/useConfirm'
import { ImportWordsModal } from '../components/ImportWordsModal'
import { labelColor } from '../components/labelColors'
import { LoadingBar } from '../components/LoadingBar'
import { SpeakButton } from '../components/SpeakButton'
import { WordForm } from '../components/WordForm'
import { AddWordDialog } from '../components/AddWordDialog'
import { WordPreviewDrawer } from '../components/WordPreviewDrawer'
import { WordNotebookDetail } from '../components/NotebookDetail'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useLanguageId } from '../hooks/useCurrentCourse'
import { useLabels } from '../hooks/useLabels'
import {
  useAddWordLabel,
  useDeleteWord,
  useRemoveWordLabel,
  useSetWordStatus,
  useUpdateWord,
  useWordDetail,
  useWordPage,
  wordPageQueryOptions,
} from '../hooks/useWords'
import { downloadCsv, toCsv } from '../lib/csv'
import { buildWordCsvSchema } from '../lib/wordCsvSchema'
import type {
  Label,
  LearningStatus,
  Word,
  WordLevel,
  WordListItem,
  WordSort,
} from '../types'

const LEARNING_STATUSES: LearningStatus[] = ['new', 'learning', 'reviewing', 'learned']
const WORD_LEVELS: WordLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const PARTS_OF_SPEECH = [
  'noun', 'verb', 'adjective', 'adverb', 'pronoun',
  'preposition', 'conjunction', 'interjection', 'article', 'numeral',
] as const
const SORT_OPTIONS: WordSort[] = [
  'created_asc', 'created_desc', 'term_asc', 'term_desc', 'level_asc', 'level_desc',
]
const PAGE_SIZES = [5, 10, 25, 50, 100] as const
type PageSize = (typeof PAGE_SIZES)[number]
const PAGE_SIZE_KEY = 'lingua.words.pageSize'

const LEARNING_STYLE: Record<LearningStatus, string> = {
  new: 'bg-slate-100 text-slate-600',
  learning: 'bg-amber-100 text-amber-700',
  reviewing: 'bg-blue-100 text-blue-700',
  learned: 'bg-emerald-100 text-emerald-700',
}

function readPageSize(): PageSize {
  const stored = Number(localStorage.getItem(PAGE_SIZE_KEY))
  return PAGE_SIZES.includes(stored as PageSize) ? stored as PageSize : 10
}

function positiveInt(value: string | null, fallback: number): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function validSort(value: string | null): WordSort {
  return SORT_OPTIONS.includes(value as WordSort) ? value as WordSort : 'created_asc'
}

function selectedOptions<T extends string>(params: URLSearchParams, key: string, allowed: readonly T[]): T[] {
  const selected = new Set(params.getAll(key))
  return allowed.filter((value) => selected.has(value))
}

const LEVEL_ORDER = new Map(WORD_LEVELS.map((level, index) => [level, index]))

function sortFullWords(words: Word[], sort: WordSort): Word[] {
  const byDate = (a: Word, b: Word) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  const byLevel = (a: Word, b: Word) =>
    (a.level ? LEVEL_ORDER.get(a.level) ?? 999 : 999) -
    (b.level ? LEVEL_ORDER.get(b.level) ?? 999 : 999)
  return [...words].sort((a, b) => {
    switch (sort) {
      case 'created_desc': return byDate(b, a) || b.id - a.id
      case 'term_asc': return a.term.localeCompare(b.term) || a.id - b.id
      case 'term_desc': return b.term.localeCompare(a.term) || b.id - a.id
      case 'level_asc': return byLevel(a, b) || a.term.localeCompare(b.term) || a.id - b.id
      case 'level_desc': return byLevel(b, a) || a.term.localeCompare(b.term) || a.id - b.id
      case 'created_asc':
      default: return byDate(a, b) || a.id - b.id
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
  const { statusFilters, levelFilters, posFilters, labelFilters } = useMemo(() => ({
    statusFilters: selectedOptions(searchParams, 'status', LEARNING_STATUSES),
    levelFilters: selectedOptions(searchParams, 'level', WORD_LEVELS),
    posFilters: [
      ...selectedOptions(searchParams, 'pos', PARTS_OF_SPEECH),
      ...[...new Set(searchParams.getAll('pos').filter(Boolean))]
        .filter((value) => !PARTS_OF_SPEECH.includes(value as typeof PARTS_OF_SPEECH[number]))
        .sort(),
    ],
    labelFilters: [...new Set(searchParams.getAll('label').map(Number).filter((id) => Number.isInteger(id) && id > 0))]
      .sort((a, b) => a - b),
  }), [searchParams])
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
  const [exporting, setExporting] = useState(false)
  const [showExporting, setShowExporting] = useState(false)

  useEffect(() => {
    if (searchInput.trim() === search) return
    const timer = window.setTimeout(() => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current)
        const value = searchInput.trim()
        if (value) next.set('search', value)
        else next.delete('search')
        next.set('page', '1')
        return next
      }, { replace: true })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, searchInput, setSearchParams])

  const filters = useMemo<WordQuery>(() => ({
    ...(search ? { search } : {}),
    ...(labelFilters.length ? { label_ids: labelFilters } : {}),
    ...(statusFilters.length ? { statuses: statusFilters } : {}),
    ...(levelFilters.length ? { levels: levelFilters } : {}),
    ...(posFilters.length ? { parts_of_speech: posFilters } : {}),
  }), [search, labelFilters, statusFilters, levelFilters, posFilters])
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
  const orderedLabelFilters = [...labelFilters].sort((a, b) =>
    (labelOrder.get(a) ?? Number.MAX_SAFE_INTEGER) - (labelOrder.get(b) ?? Number.MAX_SAFE_INTEGER) || a - b)
  const data = pageQuery.data
  const items = data?.items ?? []
  const notebookId = items.find((item) => item.id === notebookWordId)?.id ?? items[0]?.id ?? null
  const notebookQuery = useWordDetail(languageId, notebookId)

  const updateWord = useUpdateWord(languageId)
  const deleteWord = useDeleteWord(languageId)
  const addLabel = useAddWordLabel(languageId)
  const removeLabel = useRemoveWordLabel(languageId)
  const setStatus = useSetWordStatus(languageId)

  useEffect(() => {
    if (!data) return
    const nextPage = data.total_pages > 0 && page > data.total_pages
      ? data.total_pages
      : data.total_pages === 0 && page !== 1 ? 1 : null
    if (nextPage === null) return
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('page', String(nextPage))
      return next
    })
  }, [data, page, setSearchParams])

  function setUrlValue(key: string, value: string | null, resetPage = false) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (value) next.set(key, value)
      else next.delete(key)
      if (resetPage) next.set('page', '1')
      return next
    })
  }

  function toggleUrlValue(key: string, value: string | null) {
    setSearchParams((current) => {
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
    })
  }

  function update(input: WordInput) {
    if (detailWordId == null) return
    updateWord.mutate(
      { wordId: detailWordId, data: input },
      { onSuccess: () => setDrawerMode('preview') },
    )
  }

  async function remove(wordId: number) {
    const ok = await confirm({
      message: t('words.deleteConfirm'),
      confirmLabel: t('common.delete'),
      danger: true,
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
    if (!window.matchMedia('(min-width: 1100px)').matches) setPreviewOpen(true)
  }

  function openEdit(wordId: number) {
    setDrawerMode('edit')
    setDetailWordId(wordId)
    setPreviewOpen(true)
  }

  async function exportCsv() {
    if (!data?.total || !nativeLang || !targetLang) return
    const ok = await confirm({
      message: t('words.exportConfirm', { n: data.total }),
      confirmLabel: t('words.export'),
    })
    if (!ok) return
    setShowExporting(false)
    setExporting(true)
    const indicatorTimer = window.setTimeout(() => setShowExporting(true), 150)
    try {
      const words = sortFullWords(await wordsApi.list(languageId, filters), sortKey)
      const schema = buildWordCsvSchema(t, nativeLang, helperLangs, targetLang)
      const rows = words.map((word) => {
        const meaningCells = schema.meaningLangs.map(
          (language) => word.meanings.find((meaning) => meaning.language_id === language.id)?.value ?? '',
        )
        return [
          word.term, word.part_of_speech, word.level, word.phonetic, word.phonetic_native,
          word.pronunciation_note_native, ...meaningCells, word.definition_target,
          word.synonyms, word.antonyms, word.word_family, word.example_sentence,
          word.example_translation,
        ].map((value) => value ?? '')
      })
      const date = new Date().toISOString().slice(0, 10)
      downloadCsv(
        `lingua-${course?.code ?? 'words'}-words-${date}.csv`,
        toCsv([schema.headers, ...rows]),
      )
    } finally {
      window.clearTimeout(indicatorTimer)
      setShowExporting(false)
      setExporting(false)
    }
  }

  function changePageSize(nextSize: PageSize) {
    const firstVisibleIndex = (page - 1) * pageSize
    const nextPage = Math.floor(firstVisibleIndex / nextSize) + 1
    setPageSize(nextSize)
    localStorage.setItem(PAGE_SIZE_KEY, String(nextSize))
    setUrlValue('page', String(nextPage))
  }

  const activeExtraFilters = levelFilters.length + posFilters.length + labelFilters.length
  const selectedIndex = items.findIndex((item) => item.id === detailWordId)
  const hasPreviousPreview = selectedIndex > 0 || page > 1
  const hasNextPreview = selectedIndex >= 0 && (
    selectedIndex < items.length - 1 || page < (data?.total_pages ?? 0)
  )

  useEffect(() => {
    if (!previewOpen || drawerMode !== 'preview' || !data || pageQuery.isPlaceholderData) return
    const adjacentPages = [page - 1, page + 1].filter(
      (candidate) => candidate >= 1 && candidate <= data.total_pages,
    )
    for (const adjacentPage of adjacentPages) {
      queryClient.prefetchQuery(wordPageQueryOptions(languageId, {
        ...filters,
        page: adjacentPage,
        page_size: pageSize,
        sort: sortKey,
      }))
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
      const targetData = await queryClient.fetchQuery(wordPageQueryOptions(languageId, {
        ...filters,
        page: targetPage,
        page_size: pageSize,
        sort: sortKey,
      }))
      const targetWord = direction === 1
        ? targetData.items[0]
        : targetData.items[targetData.items.length - 1]
      if (!targetWord) return
      setSearchParams((current) => {
        const next = new URLSearchParams(current)
        next.set('page', String(targetPage))
        return next
      }, { replace: true })
      setDetailWordId(targetWord.id)
    } finally {
      setPreviewNavigating(false)
    }
  }

  return (
    <div className="space-y-4">
      <NotebookHeading eyebrow={t('notebook.eyebrow')} title={t('notebook.words')} description={t('notebook.description')} labelScope="word" onAdd={() => setAddOpen(true)} addLabel={t('words.add')} />
      <div className="notebook-columns">
      <section className="min-w-0 space-y-4" aria-label={t('nav.words')}>
      <div className="flex flex-col gap-2 xl:flex-row">
        <SearchField
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={t('words.searchPlaceholder')}
            className="flex-1"
            aria-label={t('words.searchPlaceholder')}
          />
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportCsv}
            disabled={!data?.total || exporting}
            aria-busy={exporting}
            className="btn-ghost relative shrink-0 overflow-hidden"
          >
            <span className={showExporting ? 'export-icon-active' : ''}><TransferIcon /></span>
            <span>{showExporting ? t('words.exporting') : t('words.export')}</span>
            {showExporting && (
              <span className="export-loading-track" role="progressbar" aria-label={t('words.exporting')}>
                <span className="export-loading-line" />
              </span>
            )}
          </button>
          <button onClick={() => setImportOpen(true)} className="btn-ghost shrink-0">
            <TransferIcon importing />
            {t('words.import')}
          </button>
        </div>
      </div>

      <div className="notebook-status-toolbar">
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={statusFilters.length === 0} onClick={() => toggleUrlValue('status', null)}>
            {t('learning.all')}
          </FilterChip>
          {LEARNING_STATUSES.map((status) => (
            <FilterChip
              key={status}
              active={statusFilters.includes(status)}
              onClick={() => toggleUrlValue('status', status)}
            >
              {t(`learning.${status}`)}
            </FilterChip>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 sm:justify-start">
          <WordFilterMenu
            labels={allLabels}
            levelFilters={levelFilters}
            posFilters={posFilters}
            labelFilters={labelFilters}
            activeCount={activeExtraFilters}
            onLevel={(value) => toggleUrlValue('level', value)}
            onPos={(value) => toggleUrlValue('pos', value)}
            onLabel={(value) => toggleUrlValue('label', value == null ? null : String(value))}
          />
          <WordSortMenu sortKey={sortKey} onSort={(value) => setUrlValue('sort', value, true)} />
        </div>
      </div>

      {activeExtraFilters > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {levelFilters.map((level) => (
            <ActiveFilterChip key={`level-${level}`} onClear={() => toggleUrlValue('level', level)}>
              {t('words.fields.level')}: {level}
            </ActiveFilterChip>
          ))}
          {posFilters.map((position) => (
            <ActiveFilterChip key={`pos-${position}`} onClear={() => toggleUrlValue('pos', position)}>
              {t('words.fields.part_of_speech')}: {t(`words.partsOfSpeech.${position}`, { defaultValue: position })}
            </ActiveFilterChip>
          ))}
          {orderedLabelFilters.map((labelId) => (
            <ActiveFilterChip key={`label-${labelId}`} onClear={() => toggleUrlValue('label', String(labelId))}>
              {t('labels.filterByLabel')}: {allLabels.find((label) => label.id === labelId)?.name ?? labelId}
            </ActiveFilterChip>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
        <span>{t('words.resultCount', { n: data?.total ?? 0 })}</span>
        {(search || statusFilters.length > 0 || activeExtraFilters > 0) && (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-sage-300 hover:bg-sage-50 hover:text-sage-700"
            onClick={() => { setSearchInput(''); setSearchParams(current => { const next = new URLSearchParams(current); for (const key of ['search', 'status', 'level', 'pos', 'label', 'page']) next.delete(key); return next }, { replace: true }) }}
          >
            <span aria-hidden="true" className="text-base leading-none text-slate-400">×</span>
            {t('usability.clearFilters')}
          </button>
        )}
      </div>

      <LoadingBar active={pageQuery.isFetching} label={t('common.loading')} />

      {pageQuery.isLoading ? (
        <div className="min-h-48" />
      ) : pageQuery.isError ? (
        <div className="card border-rose-100 bg-rose-50/60 p-6 text-center text-sm text-rose-700">
          {t('common.error')}
        </div>
      ) : items.length === 0 ? (
        <div className="card mx-auto flex w-full max-w-2xl flex-col items-center gap-1 border-dashed bg-white/50 p-10 text-center">
          <span className="text-3xl">{search || activeExtraFilters ? '⌕' : '▤'}</span>
          <p className="text-slate-400">{search || statusFilters.length || activeExtraFilters ? t('words.noResults') : t('words.empty')}</p>
          {!search && !statusFilters.length && !activeExtraFilters && <button className="btn-primary mt-4" onClick={() => setAddOpen(true)}>{t('words.add')}</button>}
        </div>
      ) : (
        <ul className="notebook-list" aria-busy={pageQuery.isFetching}>
          {items.map((word, index) => (
            <WordListRow
              key={word.id}
              word={word}
              selected={word.id === notebookId}
              position={(page - 1) * pageSize + index + 1}
              langCode={targetLang?.code}
              onPreview={() => openPreview(word.id)}
              onView={() => { openPreview(word.id); setPreviewOpen(true) }}
              onEdit={() => openEdit(word.id)}
              onDelete={() => remove(word.id)}
              onSetStatus={(status) => setStatus.mutate({ wordId: word.id, status })}
            />
          ))}
        </ul>
      )}

      {data && data.total > 0 && (
        <ListPagination
          kind="words"
          page={page}
          pageSize={pageSize}
          total={data.total}
          totalPages={data.total_pages}
          onPage={(value) => setUrlValue('page', String(value))}
          onPageSize={changePageSize}
        />
      )}
      </section>
      <aside className="notebook-page notebook-side notebook-detail-panel" aria-label={t('notebook.entry')}>

        <LoadingBar active={notebookQuery.isFetching} label={t('common.loading')} />
        {notebookQuery.isError ? <p className="py-6 text-sm text-rose-700" role="alert">{t('common.error')}</p>
          : notebookQuery.data ? <WordNotebookDetail key={notebookQuery.data.id} word={notebookQuery.data} meaningLangs={meaningLangs} targetLang={targetLang ?? undefined} onEdit={() => openEdit(notebookQuery.data!.id)} onExpand={() => { setDetailWordId(notebookQuery.data!.id); setDrawerMode('preview'); setPreviewOpen(true) }} /> : <p className="py-8 text-sm text-slate-500">{t('notebook.selectHint')}</p>}
      </aside>
      </div>

      {addOpen && course && <AddWordDialog course={course} showStartLearning
        onClose={() => setAddOpen(false)} onCreated={(word, startLearning) => {
          setUrlValue('page', '1')
          if (startLearning) setStatus.mutate({wordId: word.id, status: 'learning'})
        }} />}

      {importOpen && (
        <ImportWordsModal
          courseId={languageId} nativeLang={nativeLang} helperLangs={helperLangs}
          targetLang={targetLang} onClose={() => setImportOpen(false)}
        />
      )}

      {previewOpen && (
        <WordPreviewDrawer
          word={detailQuery.data}
          loading={detailQuery.isLoading}
          mode={drawerMode}
          navigating={previewNavigating}
          editContent={detailQuery.data && nativeLang && targetLang ? (
            <>
            {updateWord.isError && <p role="alert" className="mb-4 text-sm text-rose-600">{t('desk.saveError')}</p>}
            <WordForm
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
          ) : undefined}
          editFormId="word-drawer-edit-form"
          editSubmitting={updateWord.isPending}
          langCode={targetLang?.code}
          meaningLangs={meaningLangs}
          targetLang={targetLang ?? undefined}
          allLabels={allLabels}
          hasPrevious={hasPreviousPreview}
          hasNext={hasNextPreview}
          onPrevious={() => navigatePreview(-1)}
          onNext={() => navigatePreview(1)}
          onAddLabel={(labelId) => detailWordId != null && addLabel.mutate({ wordId: detailWordId, labelId })}
          onRemoveLabel={(labelId) => detailWordId != null && removeLabel.mutate({ wordId: detailWordId, labelId })}
          onEdit={() => setDrawerMode('edit')}
          onCancelEdit={() => setDrawerMode('preview')}
          onDelete={() => detailWordId != null && remove(detailWordId)}
          onClose={() => { setPreviewOpen(false); setDrawerMode('preview') }}
        />
      )}
    </div>
  )
}

function WordListRow({
  word,
  selected,
  position,
  langCode,
  onPreview,
  onView,
  onEdit,
  onDelete,
  onSetStatus,
}: {
  word: WordListItem
  selected: boolean
  position: number
  langCode?: string
  onPreview: () => void
  onView: () => void
  onEdit: () => void
  onDelete: () => void
  onSetStatus: (status: LearningStatus) => void
}) {
  const { t } = useTranslation()
  const visibleLabels = word.labels.slice(0, 2)
  const remainingLabels = Math.max(0, word.labels.length - visibleLabels.length)

  function action(event: React.MouseEvent, callback: () => void) {
    event.stopPropagation()
    callback()
  }

  return (
    <li
      className={`notebook-word-row group cursor-pointer focus-within:z-50 ${selected ? 'is-selected' : ''}`}
      onClick={onPreview}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) { event.preventDefault(); onPreview() }
      }}
      tabIndex={0}
    >
      <div className="notebook-row-grid">
        <span className="self-start pt-1 text-xs tabular-nums text-slate-500">{String(position).padStart(2, '0')}</span>

        <div className="min-w-0 lg:col-auto lg:row-auto">
          <div className="notebook-row-term">{word.term}</div>
          <div className="truncate text-sm text-slate-500">{word.primary_meaning || '—'}</div>
        </div>

        <div className="notebook-row-meta">
          {word.phonetic && <span>{word.phonetic}</span>}
          {langCode && <SpeakButton text={word.term} langCode={langCode} className="shrink-0" />}
          {word.level && <span className="rounded-md bg-sage-50 px-2 py-1 text-xs font-medium text-sage-600">{word.level}</span>}
          {word.part_of_speech && (
            <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
              {t(`words.partsOfSpeech.${word.part_of_speech}`, { defaultValue: word.part_of_speech })}
            </span>
          )}
          {visibleLabels.map((label) => (
            <span
              key={label.id}
              style={{ backgroundColor: labelColor(label.color) }}
              className="max-w-24 truncate rounded-full px-2 py-1 text-[11px] font-medium text-white"
            >
              {label.name}
            </span>
          ))}
          {remainingLabels > 0 && <span className="text-xs font-medium text-slate-400">+{remainingLabels}</span>}
        </div>

        <div className="notebook-row-actions">
          <div className="min-w-0 lg:col-auto lg:row-auto" onClick={(event) => event.stopPropagation()}>
            <WordStatusDropdown status={word.learning_status} onSetStatus={onSetStatus} />
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1 lg:col-auto lg:row-auto">
            <button type="button" onClick={(event) => action(event, onView)} className="btn-icon" title={t('words.preview')} aria-label={t('words.preview')}>
              <EyeIcon />
            </button>
            <button type="button" onClick={(event) => action(event, onEdit)} className="btn-icon" title={t('common.edit')} aria-label={t('common.edit')}>
              <PencilIcon />
            </button>
            <button
              type="button"
              onClick={(event) => action(event, onDelete)}
              className="btn-icon text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              title={t('common.delete')}
              aria-label={t('common.delete')}
            >
              <TrashIcon />
            </button>
          </div>
        </div>
      </div>
    </li>
  )
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
      <path d="m4 20 4.2-1 10.6-10.6a2.1 2.1 0 0 0-3-3L5.2 16 4 20Z" />
      <path d="m13.8 7.4 3 3" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" />
    </svg>
  )
}

function WordStatusDropdown({
  status,
  onSetStatus,
}: {
  status: LearningStatus
  onSetStatus: (status: LearningStatus) => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function close(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  async function pick(nextStatus: LearningStatus) {
    setOpen(false)
    if (nextStatus === status) return
    const reset = (status === 'learned' || status === 'reviewing') && nextStatus !== 'learned'
    const ok = await confirm({
      message: t(reset ? 'learning.resetConfirm' : 'learning.changeConfirm', {
        status: t(`learning.${nextStatus}`),
      }),
      confirmLabel: t('common.yes'),
      danger: reset,
    })
    if (ok) onSetStatus(nextStatus)
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${LEARNING_STYLE[status]}`}
      >
        {t(`learning.${status}`)} <span className="opacity-60">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 z-[60] mt-1 min-w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {LEARNING_STATUSES.filter(option => option === 'new' || option === 'learning').map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => pick(option)}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-slate-50 ${option === status ? 'text-sage-700' : 'text-slate-600'}`}
            >
              <span className="w-3">{option === status ? '✓' : ''}</span>
              {t(`learning.${option}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function WordFilterMenu({
  labels,
  levelFilters,
  posFilters,
  labelFilters,
  activeCount,
  onLevel,
  onPos,
  onLabel,
}: {
  labels: Label[]
  levelFilters: WordLevel[]
  posFilters: string[]
  labelFilters: number[]
  activeCount: number
  onLevel: (level: WordLevel | null) => void
  onPos: (position: string | null) => void
  onLabel: (labelId: number | null) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function close(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} className="btn-ghost px-3">
        {t('words.filters')}
        {activeCount > 0 && <span className="ml-1 rounded-full bg-sage-100 px-1.5 py-0.5 text-[10px] font-semibold text-sage-700">{activeCount}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <FilterSection title={t('words.fields.level')}>
            <FilterChip active={levelFilters.length === 0} onClick={() => onLevel(null)}>{t('learning.all')}</FilterChip>
            {WORD_LEVELS.map((level) => <FilterChip key={level} active={levelFilters.includes(level)} onClick={() => onLevel(level)}>{level}</FilterChip>)}
          </FilterSection>
          <FilterSection title={t('words.fields.part_of_speech')}>
            <FilterChip active={posFilters.length === 0} onClick={() => onPos(null)}>{t('learning.all')}</FilterChip>
            {PARTS_OF_SPEECH.map((position) => (
              <FilterChip key={position} active={posFilters.includes(position)} onClick={() => onPos(position)}>
                {t(`words.partsOfSpeech.${position}`)}
              </FilterChip>
            ))}
          </FilterSection>
          <FilterSection title={t('labels.filterByLabel')}>
            <FilterChip active={labelFilters.length === 0} onClick={() => onLabel(null)}>{t('labels.all')}</FilterChip>
            {labels.map((label) => (
              <FilterChip key={label.id} active={labelFilters.includes(label.id)} color={labelColor(label.color)} onClick={() => onLabel(label.id)}>
                {label.name}
              </FilterChip>
            ))}
          </FilterSection>
        </div>
      )}
    </div>
  )
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mb-3 last:mb-0"><h3 className="mb-1.5 text-xs font-semibold text-slate-500">{title}</h3><div className="flex flex-wrap gap-1.5">{children}</div></section>
}

function WordSortMenu({ sortKey, onSort }: { sortKey: WordSort; onSort: (sort: WordSort) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function close(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} className="btn-ghost cursor-pointer px-3">{t('words.sort')}</button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 min-w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {SORT_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => { onSort(option); setOpen(false) }}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 ${sortKey === option ? 'text-sage-700' : 'text-slate-600'}`}
            >
              <span className="w-3 text-[10px]">{sortKey === option ? '✓' : ''}</span>
              {t(`words.sortOptions.${option}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
