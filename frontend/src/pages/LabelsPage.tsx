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
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useConfirm } from '../hooks/useConfirm'
import { NavigationIcon } from '../components/NavigationIcon'
import { NotebookPageHeading } from '../components/NotebookPageHeading'
import { QuickAddButton } from '../components/QuickAddPanel'
import { LabelBadge } from '../components/LabelBadge'
import { LabelColorPalette } from '../components/LabelColorPalette'
import { LABEL_PALETTE } from '../components/labelColors'
import { LoadingState } from '../components/LoadingBar'
import { EntryDialog } from '../components/EntryDialog'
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
  const [editingLabel, setEditingLabel] = useState<Label | null>(null)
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

  function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editingLabel || !name.trim()) return
    updateLabel.mutate(
      { labelId: editingLabel.id, data: { name: name.trim(), color } },
      {
        onSuccess: (updated) => {
          setLocalList((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
          setEditingLabel(null)
        },
      },
    )
  }

  function openEdit(label: Label) {
    setEditingLabel(label)
    setName(label.name)
    setColor(label.color ?? LABEL_PALETTE[0])
  }

  async function remove({ id, name }: Label) {
    const ok = await confirm({
      message: t('labels.deleteConfirm', { name }),
      kind: 'delete',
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
        deleteLabel.isError) && (
        <p role="alert" className="text-rose-700">
          {t('desk.saveError')}
        </p>
      )}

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
          <SortableContext items={localList.map((l) => l.id)} strategy={rectSortingStrategy}>
            <ul
              ref={sortingArea}
              className="isolate grid grid-cols-1 gap-3 overflow-clip -mx-1.5 p-1.5 min-[420px]:grid-cols-2 md:grid-cols-4"
            >
              {localList.map((label) => (
                <SortableLabelCard
                  key={label.id}
                  label={label}
                  onEdit={() => openEdit(label)}
                  onDelete={() => remove(label)}
                  t={t}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {addOpen && (
        <EntryDialog
          compact
          title={t('labels.addTitle')}
          busy={createLabel.isPending}
          onClose={() => setAddOpen(false)}
        >
          <LabelDraft name={name} color={color} />
          <form onSubmit={create} className="space-y-4">
            <label className="block">
              <span className="field-label">{t('labels.namePlaceholder')}</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label={t('labels.namePlaceholder')}
                required
                maxLength={100}
                placeholder={t('labels.namePlaceholder')}
                className="input"
                autoFocus
              />
            </label>
            <div>
              <span className="field-label">{t('labels.color')}</span>
              <LabelColorPalette value={color} onChange={setColor} />
            </div>
            <button type="submit" disabled={createLabel.isPending} className="btn-primary w-full">
              {t('labels.add')}
            </button>
          </form>
        </EntryDialog>
      )}

      {editingLabel && (
        <EntryDialog
          compact
          title={t('common.edit')}
          busy={updateLabel.isPending}
          onClose={() => setEditingLabel(null)}
        >
          <LabelDraft name={name} color={color} />
          <form onSubmit={saveEdit} className="space-y-4">
            <label className="block">
              <span className="field-label">{t('labels.namePlaceholder')}</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label={t('labels.namePlaceholder')}
                required
                maxLength={100}
                placeholder={t('labels.namePlaceholder')}
                className="input"
                autoFocus
              />
            </label>
            <div>
              <span className="field-label">{t('labels.color')}</span>
              <LabelColorPalette value={color} onChange={setColor} />
            </div>
            <button type="submit" disabled={updateLabel.isPending} className="btn-primary w-full">
              {t('common.save')}
            </button>
          </form>
        </EntryDialog>
      )}
    </div>
  )
}

function SortableLabelCard({
  label,
  onEdit,
  onDelete,
  t,
}: {
  label: Label
  onEdit: () => void
  onDelete: () => void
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
      className={`card group flex items-center justify-between gap-2 p-3 transition-[border-color,box-shadow] ${isDragging ? 'z-10 border-sage-400 shadow-lg' : 'hover:border-slate-300'}`}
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
      <div className="flex-1 min-w-0">
        <LabelBadge label={label} />
      </div>
      <div className="flex shrink-0 gap-1 transition">
        <button
          type="button"
          onClick={onEdit}
          className="btn-icon"
          title={t('common.edit')}
          aria-label={`${t('common.edit')}: ${label.name}`}
        >
          <NavigationIcon name="edit" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="btn-icon btn-icon-danger"
          title={t('common.delete')}
          aria-label={`${t('common.delete')}: ${label.name}`}
        >
          <NavigationIcon name="delete" />
        </button>
      </div>
    </li>
  )
}

function LabelDraft({ name, color }: { name: string; color: string }) {
  useDraftGuard({ name, color })
  return null
}
