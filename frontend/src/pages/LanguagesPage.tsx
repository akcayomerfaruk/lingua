import '../quick-add.css'
import { NavigationIcon } from '../components/NavigationIcon'
import { NotebookMessage } from '../components/NotebookMessage'
import SearchField from '../components/SearchField'
import { CreateNotebookDialog } from '../components/CreateNotebookDialog'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { CollisionDetection, DragEndEvent, Modifier } from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useConfirm } from '../hooks/useConfirm'
import { useOperationNotification } from '../hooks/useOperationNotification'
import { LoadingState } from '../components/LoadingBar'
import { NotebookLoadError } from '../components/NotebookLoadError'
import { useDeleteLanguage, useLanguages, useReorderLanguages } from '../hooks/useLanguages'
import { courseSlug, findCourseBySlug } from '../lib/courseSlug'
import { langName } from '../lib/langName'
import { normalizeLanguageSearch } from '../lib/languageSearch'
import { useWordCounts, useDueWordCount } from '../hooks/useWords'
import { useTopicCounts } from '../hooks/useTopics'
import {
  clearSelectedCourseSlug,
  getSelectedCourseSlug,
  setSelectedCourseSlug,
} from '../lib/selectedLanguage'
import type { Language } from '../types'
import { libraryView, rememberCover } from '../lib/notebookTransition'
import '../notebook-library.css'

// Empty cells in the last grid row are not targets in the row above them.
const shelfCollision: CollisionDetection = (args) => {
  const pointer = args.pointerCoordinates
  if (!pointer) return closestCenter(args)
  const hits = pointerWithin(args)
  if (hits.length) return hits
  const row = args.droppableContainers.filter((container) => {
    const rect = args.droppableRects.get(container.id)
    return rect && pointer.y >= rect.top && pointer.y <= rect.bottom
  })
  if (row.length) return closestCenter({ ...args, droppableContainers: row })
  const intersections = rectIntersection(args)
  return intersections.length ? intersections : [{ id: args.active.id }]
}

export function LanguagesPage({ inlineCreateOpen }: { inlineCreateOpen: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const notify = useOperationNotification()
  const { data: languages, isLoading, isError, isFetching, refetch } = useLanguages()
  const reorderLangs = useReorderLanguages()
  const deleteLang = useDeleteLanguage()
  const [manage, setManage] = useState(false)
  const [orderStatus, setOrderStatus] = useState<'idle' | 'saving' | 'error'>('idle')
  const [pendingOrder, setPendingOrder] = useState<number[] | null>(null)
  const lastOrder = useRef<Language[]>([])
  const [search, updateSearch] = useState(() => libraryView.search)
  function setSearch(value: string) {
    libraryView.search = value
    updateSearch(value)
  }
  const [params, setParams] = useSearchParams()
  const addOpen = params.get('create') === '1'
  function setAddOpen(value: boolean) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set('create', '1')
        else next.delete('create')
        return next
      },
      { replace: true },
    )
  }
  const sortingArea = useRef<HTMLUListElement>(null)
  const list = languages ?? []
  const orderIndexes = new Map(pendingOrder?.map((id, index) => [id, index]))
  const organizerList = pendingOrder
    ? [...list].sort(
        (a, b) => (orderIndexes.get(a.id) ?? list.length) - (orderIndexes.get(b.id) ?? list.length),
      )
    : list
  const storedSlug = getSelectedCourseSlug()
  const selected = findCourseBySlug(list, storedSlug ?? undefined)
  const selectedSlug = selected ? courseSlug(selected) : null
  const visible = list.filter((lang) =>
    normalizeLanguageSearch(
      [
        langName(t, lang.code, lang.name),
        lang.code,
        lang.native_name,
        langName(t, lang.native_language.code, lang.native_language.name),
        ...lang.helper_languages.map((helper) => langName(t, helper.code, helper.name)),
      ].join(' '),
    ).includes(normalizeLanguageSearch(search)),
  )
  const busy = orderStatus === 'saving' || deleteLang.isPending
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const keepInsideShelf: Modifier = ({ transform, activeNodeRect }) => {
    const bounds = sortingArea.current?.getBoundingClientRect()
    if (!bounds || !activeNodeRect) return transform
    return {
      ...transform,
      x: Math.max(
        bounds.left + 4 - activeNodeRect.left,
        Math.min(transform.x, bounds.right - 4 - activeNodeRect.right),
      ),
      y: Math.max(
        bounds.top + 4 - activeNodeRect.top,
        Math.min(transform.y, bounds.bottom - 4 - activeNodeRect.bottom),
      ),
    }
  }
  function identity(lang: Language) {
    return `${langName(t, lang.code, lang.name)} · ${t('languages.nativeLabel')}: ${langName(t, lang.native_language.code, lang.native_language.name)}${lang.helper_languages.length ? ` · ${t('languages.helperLabel')}: ${lang.helper_languages.map((helper) => langName(t, helper.code, helper.name)).join(', ')}` : ''}`
  }
  async function saveOrder(reordered: Language[]) {
    if (busy) return
    lastOrder.current = reordered
    setPendingOrder(reordered.map((lang) => lang.id))
    setOrderStatus('saving')
    const failed = await reorderLangs.mutateAsync(reordered.map((lang) => lang.id)).then(
      () => false,
      () => true,
    )
    setPendingOrder(null)
    setOrderStatus(failed ? 'error' : 'idle')
    if (!failed) notify(t('notebookLibrary.orderSaved'))
  }
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= organizerList.length || from === to || busy) return
    const id = organizerList[from].id
    void saveOrder(arrayMove(organizerList, from, to)).then(() =>
      requestAnimationFrame(() =>
        sortingArea.current
          ?.querySelector<HTMLElement>(`[data-notebook-id="${id}"] .notebook-organizer-grip`)
          ?.focus({ preventScroll: true }),
      ),
    )
  }
  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over)
      move(
        organizerList.findIndex((lang) => lang.id === active.id),
        organizerList.findIndex((lang) => lang.id === over.id),
      )
  }
  async function remove(lang: Language) {
    if (busy) return
    const ok = await confirm({
      message: t('languages.deleteConfirm', { name: identity(lang) }),
      kind: 'delete',
    })
    if (ok)
      deleteLang.mutate(lang.id, {
        onSuccess: () => {
          if (selectedSlug === courseSlug(lang)) clearSelectedCourseSlug()
          if (list.length === 1) setManage(false)
        },
      })
  }

  return (
    <div
      className="notebook-spread notebook-library space-y-6"
      data-library-ready={(!isLoading && !isError) || undefined}
    >
      <header className="notebook-library-header spread-heading">
        <div>
          <h1 className="desk-title">{t('desk.notebooks')}</h1>
          <p className="notebook-description">{t('picker.intro')}</p>
        </div>
        <div className="notebook-library-actions">
          {list.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setManage((value) => !value)
                setOrderStatus('idle')
              }}
              className={`spread-action ${manage ? 'btn-primary' : 'btn-secondary'}`}
            >
              {t(manage ? 'notebookLibrary.done' : 'notebookLibrary.manage')}
            </button>
          )}
          {!manage && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setAddOpen(true)}
              className="btn-primary spread-action quick-add-primary"
            >
              <NavigationIcon name="plus" />
              {t('notebookLibrary.new')}
            </button>
          )}
        </div>
      </header>
      {!manage && list.length > 0 && (
        <div className="library-toolbar">
          <SearchField
            aria-label={t('picker.search')}
            placeholder={t('picker.search')}
            autoComplete="off"
            name="notebook-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <span role="status">
            {search.trim()
              ? t('notebookLibrary.filtered', { visible: visible.length, total: list.length })
              : t('notebookLibrary.total', { count: list.length })}
          </span>
        </div>
      )}
      {deleteLang.isError && (
        <p role="alert" className="notebook-field-error">
          {t('desk.saveError')}
        </p>
      )}
      {isLoading ? (
        <LoadingState label={t('common.loading')} />
      ) : isError ? (
        <NotebookLoadError retrying={isFetching} onRetry={() => void refetch()} />
      ) : list.length === 0 ? (
        <NotebookMessage
          art="notebook"
          title={t('notebookLibrary.emptyTitle')}
          text={t('notebookLibrary.emptyDescription')}
        >
          <button
            type="button"
            className="btn-primary spread-action quick-add-primary"
            onClick={() => setAddOpen(true)}
          >
            <NavigationIcon name="plus" />
            {t('notebookLibrary.new')}
          </button>
        </NotebookMessage>
      ) : manage ? (
        <section className="notebook-organizer">
          <div
            className="notebook-order-status"
            role={orderStatus === 'error' ? 'alert' : 'status'}
          >
            {orderStatus !== 'idle' && (
              <span>
                {t(`notebookLibrary.order${orderStatus === 'saving' ? 'Saving' : 'Failed'}`)}
              </span>
            )}
            {orderStatus === 'error' && (
              <button
                type="button"
                className="notebook-order-retry"
                onClick={() => void saveOrder(lastOrder.current)}
              >
                {t('insights.retry')}
              </button>
            )}
          </div>
          <DndContext
            sensors={sensors}
            collisionDetection={shelfCollision}
            modifiers={[keepInsideShelf]}
            autoScroll={false}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={organizerList.map((lang) => lang.id)}
              strategy={rectSortingStrategy}
            >
              <ul ref={sortingArea} className="notebook-organizer-grid">
                {organizerList.map((lang, index) => (
                  <SortableLangCard
                    key={lang.id}
                    lang={lang}
                    description={identity(lang)}
                    busy={busy}
                    first={index === 0}
                    last={index === organizerList.length - 1}
                    onDelete={() => void remove(lang)}
                    onMove={(direction) => move(index, index + direction)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </section>
      ) : visible.length === 0 ? (
        <NotebookMessage art="search" title={t('usability.noMatches')}>
          <button className="btn-secondary" onClick={() => setSearch('')}>
            {t('usability.clearFilters')}
          </button>
        </NotebookMessage>
      ) : (
        <ul className="notebook-shelf">
          {visible.map((lang) => (
            <li
              key={lang.id}
              data-notebook-slug={courseSlug(lang)}
              data-color={lang.color ?? 'sage'}
              className={`desk-cover ${selectedSlug === courseSlug(lang) ? 'is-current' : ''}`}
            >
              <Link
                className="desk-cover-open"
                to={`/languages/${courseSlug(lang)}/today`}
                aria-label={t('notebookLibrary.open', { name: identity(lang) })}
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return
                  rememberCover(courseSlug(lang), event.currentTarget.parentElement!)
                  setSelectedCourseSlug(courseSlug(lang))
                }}
              >
                <span className="notebook-bookmark" aria-hidden="true">
                  {selectedSlug === courseSlug(lang) && (
                    <svg
                      className="notebook-current-check"
                      viewBox="0 0 16 16"
                      width="13"
                      height="13"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="m3 8 3 3 7-7" />
                    </svg>
                  )}
                </span>
                <div className="notebook-cover-topline">
                  <span className="notebook-cover-code">{lang.code.toUpperCase()}</span>
                  {selectedSlug === courseSlug(lang) && (
                    <span className="notebook-cover-current">
                      {t('notebookLibrary.lastOpened')}
                    </span>
                  )}
                </div>
                <div className="notebook-cover-content">
                  <h2>{langName(t, lang.code, lang.name)}</h2>
                  <p
                    className="notebook-cover-local-name"
                    aria-hidden={
                      normalizeLanguageSearch(lang.native_name) ===
                        normalizeLanguageSearch(langName(t, lang.code, lang.name)) || undefined
                    }
                  >
                    {normalizeLanguageSearch(lang.native_name) !==
                      normalizeLanguageSearch(langName(t, lang.code, lang.name)) &&
                      lang.native_name}
                  </p>
                  <CourseMeta lang={lang} />
                  <CoverCounts id={lang.id} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {addOpen && !inlineCreateOpen && (
        <CreateNotebookDialog
          onClose={() => setAddOpen(false)}
          onCreated={(course) => {
            setSearch('')
            setManage(false)
            setAddOpen(false)
            setSelectedCourseSlug(courseSlug(course))
            navigate(`/languages/${courseSlug(course)}/today`)
          }}
        />
      )}
    </div>
  )
}

function CourseMeta({ lang }: { lang: Language }) {
  const { t } = useTranslation()
  return (
    <div className="notebook-cover-meta">
      <p>
        <span>{t('languages.nativeLabel')}:</span>{' '}
        {langName(t, lang.native_language.code, lang.native_language.native_name)}
      </p>
      <p
        className="notebook-cover-helpers"
        aria-hidden={lang.helper_languages.length === 0 || undefined}
      >
        {lang.helper_languages.length > 0 && (
          <>
            <span>{t('languages.helperLabel')}:</span>{' '}
            {lang.helper_languages
              .map((helper) => langName(t, helper.code, helper.name))
              .join(', ')}
          </>
        )}
      </p>
    </div>
  )
}

function SortableLangCard({
  lang,
  description,
  busy,
  first,
  last,
  onDelete,
  onMove,
}: {
  lang: Language
  description: string
  busy: boolean
  first: boolean
  last: boolean
  onDelete: () => void
  onMove: (direction: number) => void
}) {
  const { t } = useTranslation()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: lang.id,
    disabled: busy,
    transition: { duration: 750, easing: 'cubic-bezier(.22,.61,.36,1)' },
  })
  return (
    <li
      ref={setNodeRef}
      data-notebook-id={lang.id}
      data-color={lang.color ?? 'sage'}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`notebook-organizer-card ${isDragging ? 'is-dragging' : ''}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={busy}
        className="notebook-organizer-grip"
        aria-label={`${t('languages.reorder')}: ${description}`}
      >
        <svg viewBox="0 0 16 24" width="12" height="18" fill="currentColor" aria-hidden="true">
          {[6, 12, 18].map((y) => (
            <g key={y}>
              <circle cx="5" cy={y} r="1.3" />
              <circle cx="11" cy={y} r="1.3" />
            </g>
          ))}
        </svg>
      </button>
      <div className="notebook-organizer-content">
        <span className="notebook-cover-code">{lang.code.toUpperCase()}</span>
        <h2>{langName(t, lang.code, lang.name)}</h2>
        <CourseMeta lang={lang} />
      </div>
      <div className="notebook-organizer-actions">
        <div className="notebook-order-buttons">
          {([-1, 1] as const).map((direction) => (
            <button
              type="button"
              key={direction}
              disabled={busy || (direction === -1 ? first : last)}
              title={t(
                direction === -1 ? 'notebookLibrary.moveEarlier' : 'notebookLibrary.moveLater',
              )}
              aria-label={`${t(direction === -1 ? 'notebookLibrary.moveEarlier' : 'notebookLibrary.moveLater')}: ${description}`}
              onClick={() => onMove(direction)}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d={direction === -1 ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'} />
              </svg>
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onDelete}
          className="notebook-organizer-delete"
          aria-label={`${t('common.delete')}: ${description}`}
        >
          <svg
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
          </svg>
        </button>
      </div>
    </li>
  )
}

function CoverCounts({ id }: { id: number }) {
  const { t } = useTranslation()
  const words = useWordCounts(id),
    topics = useTopicCounts(id),
    due = useDueWordCount(id)
  if (words.isError || topics.isError || due.isError)
    return (
      <div className="desk-cover-counts">
        <span>{t('notebookLibrary.countsError')}</span>
      </div>
    )
  if (words.isPending || topics.isPending || due.isPending)
    return (
      <div className="desk-cover-counts">
        <span>{t('common.loading')}</span>
      </div>
    )
  return (
    <div className="desk-cover-counts">
      {words.data.total === 0 && topics.data.total === 0 ? (
        <span>{t('notebookLibrary.emptyNotebook')}</span>
      ) : (
        <span>
          {t('notebookLibrary.words', { count: words.data.total })}
          <span aria-hidden="true"> · </span>
          {t('notebookLibrary.topics', { count: topics.data.total })}
        </span>
      )}
      <span className="notebook-cover-due" aria-hidden={due.data === 0 || undefined}>
        {due.data > 0 && t('notebookLibrary.due', { count: due.data })}
      </span>
    </div>
  )
}
