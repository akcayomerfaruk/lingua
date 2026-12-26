import { NotebookMessage } from '../components/NotebookMessage'
import { BackControl } from '../components/BackControl'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, Modifier } from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { topicsApi } from '../api/topics'
import { wordsApi } from '../api/words'
import { useConfirm } from '../hooks/useConfirm'
import { NavigationIcon } from '../components/NavigationIcon'
import { NotebookPageHeading } from '../components/NotebookPageHeading'
import { QuickAddButton } from '../components/QuickAddPanel'
import { LabelBadge } from '../components/LabelBadge'
import { LabelColorPalette } from '../components/LabelColorPalette'
import { LABEL_PALETTE } from '../components/labelColors'
import { LoadingState } from '../components/LoadingBar'
import { EntryDialog, EntryFormActions } from '../components/EntryDialog'
import { useDraftGuard } from '../hooks/useDraftGuard'
import { useLanguageId } from '../hooks/useCurrentCourse'
import {
  useCreateLabel,
  useDeleteLabel,
  useLabels,
  useReorderLabels,
  useUpdateLabel,
} from '../hooks/useLabels'
import type { Label } from '../types'
import { ErrorNotice } from '../components/ErrorNotice'

export function LabelsPage() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const languageId = useLanguageId()
  const [params] = useSearchParams()
  const scope = params.get('scope') === 'topic' ? 'topic' : 'word'
  const location = useLocation()
  const candidate = location.state?.returnTo
  const listPath = location.pathname.replace(/\/labels$/, scope === 'topic' ? '/topics' : '/words')
  const returnTo =
    typeof candidate === 'string' &&
    (candidate === listPath || candidate.startsWith(listPath + '?'))
      ? candidate
      : listPath
  const { data: labels, isLoading, isError, refetch } = useLabels(languageId, scope)
  const createLabel = useCreateLabel(languageId, scope)
  const updateLabel = useUpdateLabel(languageId, scope)
  const reorderLabels = useReorderLabels(languageId, scope)
  const deleteLabel = useDeleteLabel(languageId, scope)

  const [addOpen, setAddOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [editDirty, setEditDirty] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(LABEL_PALETTE[0])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [localList, setLocalList] = useState<Label[]>(() => labels ?? [])
  const [syncedLabels, setSyncedLabels] = useState(labels)
  const sortingArea = useRef<HTMLUListElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const keepInsideLabels: Modifier = ({ transform, activeNodeRect }) => {
    const bounds = sortingArea.current?.getBoundingClientRect()
    if (!bounds || !activeNodeRect) return transform

    const inset = 6
    return {
      ...transform,
      x: Math.max(
        bounds.left + inset - activeNodeRect.left,
        Math.min(transform.x, bounds.right - inset - activeNodeRect.right),
      ),
      y: Math.max(
        bounds.top + inset - activeNodeRect.top,
        Math.min(transform.y, bounds.bottom - inset - activeNodeRect.bottom),
      ),
    }
  }

  if (activeId === null && syncedLabels !== labels) {
    setSyncedLabels(labels)
    const serverList = labels ?? []
    const serverIds = new Set(serverList.map((l) => l.id))
    const localIds = new Set(localList.map((l) => l.id))
    const changed =
      serverList.length !== localList.length ||
      serverList.some((l) => !localIds.has(l.id)) ||
      localList.some((l) => !serverIds.has(l.id))
    const edited = serverList.some((label) => {
      const local = localList.find((item) => item.id === label.id)
      return local && (local.name !== label.name || local.color !== label.color)
    })
    if (changed || edited) setLocalList(serverList)
  }

  function openAdd() {
    setName('')
    setColor(LABEL_PALETTE[0])
    setAddOpen(true)
  }

  function create(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    createLabel.mutate(
      { name: name.trim(), color },
      {
        onSuccess: () => {
          setName('')
          setColor(LABEL_PALETTE[0])
          setAddOpen(false)
        },
      },
    )
  }

  const selected = localList.find((label) => label.id === selectedId) ?? localList[0]

  function saveEdit(label: Label, data: { name: string; color: string }) {
    updateLabel.mutate(
      { labelId: label.id, data },
      {
        onSuccess: (updated) =>
          setLocalList((prev) => prev.map((l) => (l.id === updated.id ? updated : l))),
      },
    )
  }

  async function select(label: Label) {
    if (label.id === selected?.id) return
    if (editDirty && !(await confirm({ kind: 'leave', message: t('reliability.discardDraft') })))
      return
    setEditDirty(false)
    setSelectedId(label.id)
  }

  async function remove({ id, name }: Label) {
    const ok = await confirm({
      message: t('labels.deleteConfirm', { name }),
      kind: 'delete',
      entry: { title: name },
    })
    if (ok) deleteLabel.mutate(id)
  }

  function handleDragStart(event: { active: { id: number | string } }) {
    setActiveId(event.active.id as number)
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveId(null)
    if (!over || active.id === over.id) return
    const oldIndex = localList.findIndex((l) => l.id === active.id)
    const newIndex = localList.findIndex((l) => l.id === over.id)
    const reordered = arrayMove(localList, oldIndex, newIndex)
    setLocalList(reordered)
    reorderLabels.mutate(reordered.map((l) => l.id))
  }

  return (
    <div className="space-y-5">
      <BackControl to={returnTo}>{t(scope === 'topic' ? 'nav.topics' : 'nav.words')}</BackControl>
      <NotebookPageHeading
        title={t(scope === 'topic' ? 'labels.topicTitle' : 'labels.wordTitle')}
        description={t('library.labelsHint')}
      >
        <QuickAddButton label={t('labels.add')} onClick={openAdd} />
      </NotebookPageHeading>
      {(createLabel.isError ||
        updateLabel.isError ||
        reorderLabels.isError ||
        deleteLabel.isError) && <ErrorNotice>{t('desk.saveError')}</ErrorNotice>}

      {isLoading ? (
        <LoadingState label={t('common.loading')} />
      ) : isError ? (
        <NotebookMessage art="error" role="alert" text={t('desk.loadError')}>
          <button type="button" className="btn-secondary" onClick={() => void refetch()}>
            {t('insights.retry')}
          </button>
        </NotebookMessage>
      ) : localList.length === 0 ? (
        <NotebookMessage art="label" title={t('labels.empty')}>
          <QuickAddButton label={t('labels.add')} onClick={openAdd} />
        </NotebookMessage>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[keepInsideLabels]}
          autoScroll={false}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="open-book label-book">
            <section className="book-side is-plain" aria-label={t('nav.labels')}>
              <SortableContext
                items={localList.map((l) => l.id)}
                strategy={verticalListSortingStrategy}
              >
                <ul ref={sortingArea} className="label-list">
                  {localList.map((label) => (
                    <SortableLabelRow
                      key={label.id}
                      label={label}
                      selected={label.id === selected?.id}
                      onSelect={() => void select(label)}
                      t={t}
                    />
                  ))}
                </ul>
              </SortableContext>
            </section>
            {selected && (
              <LabelPage
                key={`${selected.id}:${selected.name}:${selected.color}`}
                label={selected}
                scope={scope}
                languageId={languageId}
                listPath={listPath}
                busy={updateLabel.isPending}
                onDirty={setEditDirty}
                onSave={(data) => saveEdit(selected, data)}
                onDelete={() => void remove(selected)}
              />
            )}
          </div>
        </DndContext>
      )}

      {addOpen && (
        <EntryDialog
          compact
          form
          title={t('labels.addTitle')}
          busy={createLabel.isPending}
          onClose={() => setAddOpen(false)}
          footer={
            <EntryFormActions
              formId="label-add-form"
              submitting={createLabel.isPending}
              submitLabel={t('common.add')}
              submittingLabel={t('common.adding')}
              onCancel={() => setAddOpen(false)}
            />
          }
        >
          <LabelDraft name={name} color={color} />
          <div className="entry-form-layout">
            <form id="label-add-form" onSubmit={create} className="entry-form space-y-4">
              <LabelFields
                name={name}
                color={color}
                onName={setName}
                onColor={setColor}
                autoFocus
              />
            </form>
            <aside className="entry-preview" aria-hidden="true">
              <p className="book-kicker">{t('editor.inNotebook')}</p>
              <div className="entry-card">
                <div className="entry-chips">
                  <LabelBadge
                    label={
                      { id: 0, name: name.trim() || t('labels.namePlaceholder'), color } as Label
                    }
                  />
                </div>
              </div>
            </aside>
          </div>
        </EntryDialog>
      )}
    </div>
  )
}

function LabelFields({
  name,
  color,
  onName,
  onColor,
  autoFocus,
}: {
  name: string
  color: string
  onName: (name: string) => void
  onColor: (color: string) => void
  autoFocus?: boolean
}) {
  const { t } = useTranslation()
  return (
    <>
      <label className="block">
        <span className="field-label">{t('labels.namePlaceholder')}</span>
        <input
          value={name}
          onChange={(e) => onName(e.target.value)}
          aria-label={t('labels.namePlaceholder')}
          required
          maxLength={100}
          className="input"
          autoFocus={autoFocus}
        />
      </label>
      <div>
        <span className="field-label">{t('labels.color')}</span>
        <LabelColorPalette value={color} onChange={onColor} />
      </div>
    </>
  )
}

/** The right page: the label's name and colour, and what it holds. */
function LabelPage({
  label,
  scope,
  languageId,
  listPath,
  busy,
  onDirty,
  onSave,
  onDelete,
}: {
  label: Label
  scope: 'word' | 'topic'
  languageId: number
  listPath: string
  busy: boolean
  onDirty: (dirty: boolean) => void
  onSave: (data: { name: string; color: string }) => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const saved = { name: label.name, color: label.color ?? LABEL_PALETTE[0] }
  const [draft, setDraft] = useState(saved)
  const dirty = draft.name !== saved.name || draft.color !== saved.color
  const entries = useQuery({
    queryKey: ['languages', languageId, 'label-entries', scope, label.id],
    queryFn: async () => {
      if (scope === 'word') {
        const page = await wordsApi.page(languageId, {
          page: 1,
          page_size: 10,
          sort: 'created_desc',
          label_ids: [label.id],
        })
        return {
          total: page.total,
          items: page.items.map((word) => ({
            id: word.id,
            title: word.term,
            detail: word.primary_meaning,
            level: word.level,
          })),
        }
      }
      const page = await topicsApi.queryPage(languageId, {
        page: 1,
        pageSize: 10,
        search: '',
        statuses: [],
        levels: [],
        labelIds: [label.id],
        sort: 'created_desc',
      })
      return {
        total: page.total,
        items: page.items.map((topic) => ({
          id: topic.id,
          title: topic.title,
          detail: topic.description,
          level: topic.level,
        })),
      }
    },
  })
  function change(next: typeof draft) {
    setDraft(next)
    onDirty(next.name !== saved.name || next.color !== saved.color)
  }
  return (
    <form
      className="book-page"
      aria-label={label.name}
      onSubmit={(event) => {
        event.preventDefault()
        if (draft.name.trim()) onSave({ name: draft.name.trim(), color: draft.color })
      }}
    >
      <LabelFields
        name={draft.name}
        color={draft.color}
        onName={(name) => change({ ...draft, name })}
        onColor={(color) => change({ ...draft, color })}
      />
      <section className="label-entries" aria-label={t('labels.entries')}>
        <h2 className="book-kicker">
          {t('labels.entries')}
          {entries.data ? ` (${entries.data.total})` : ''}
        </h2>
        {entries.isError ? (
          <ErrorNotice>{t('desk.loadError')}</ErrorNotice>
        ) : entries.data?.total === 0 ? (
          <p className="entry-empty">{t('labels.noEntries')}</p>
        ) : (
          <>
            <ul>
              {entries.data?.items.map((entry) => (
                <li key={entry.id}>
                  <strong dir="auto">{entry.title}</strong>
                  <span dir="auto">{entry.detail}</span>
                  {entry.level && <span className="entry-chip">{entry.level}</span>}
                </li>
              ))}
            </ul>
            {(entries.data?.total ?? 0) > 10 && (
              <Link className="today-show-all" to={`${listPath}?label=${label.id}`}>
                {t('todayAgenda.showAll')}
              </Link>
            )}
          </>
        )}
      </section>
      <div className="book-actions">
        <button type="button" className="btn-ghost" onClick={onDelete}>
          <NavigationIcon name="delete" />
          {t('common.delete')}
        </button>
        <button type="submit" className="btn-primary" disabled={busy || !dirty}>
          {t(busy ? 'common.saving' : 'common.save')}
        </button>
      </div>
    </form>
  )
}

function SortableLabelRow({
  label,
  selected,
  onSelect,
  t,
}: {
  label: Label
  selected: boolean
  onSelect: () => void
  t: (key: string) => string
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: label.id })
  const style = {
    transform: CSS.Translate.toString(transform),
    transition: transition ? 'transform 700ms ease' : undefined,
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`${selected ? 'is-selected' : ''}${isDragging ? ' is-dragging' : ''}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className="btn-icon cursor-grab touch-none text-slate-500 active:cursor-grabbing"
        aria-label={`${t('languages.reorder')}: ${label.name}`}
      >
        <NavigationIcon name="grip" />
      </button>
      <button type="button" className="label-row" aria-pressed={selected} onClick={onSelect}>
        <LabelBadge label={label} />
      </button>
    </li>
  )
}

function LabelDraft({ name, color }: { name: string; color: string }) {
  useDraftGuard({ name, color })
  return null
}
