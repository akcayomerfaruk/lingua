import { LanguagePicker as LangPicker } from '../components/LanguagePicker'
import SearchField from '../components/SearchField'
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
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { CourseInput, LangRef } from '../api/languages'
import { useConfirm } from '../hooks/useConfirm'
import { LoadingState } from '../components/LoadingBar'
import { Modal } from '../components/Modal'
import {
  useCatalog,
  useCreateLanguage,
  useDeleteLanguage,
  useLanguages,
  useUpdateLanguage,
} from '../hooks/useLanguages'
import { translateApiError } from '../lib/apiErrors'
import { courseSlug } from '../lib/courseSlug'
import { langName } from '../lib/langName'
import { useWordCounts, useDueWords } from '../hooks/useWords'
import { useTopicCounts } from '../hooks/useTopics'
import { getSelectedCourseSlug, setSelectedCourseSlug } from '../lib/selectedLanguage'
import type { Language, LanguageBrief } from '../types'

const MAX_HELPERS = 3

export function LanguagesPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const { data: languages, isLoading, isError, refetch } = useLanguages()
  const { data: catalog } = useCatalog()
  const createLang = useCreateLanguage()
  const updateLang = useUpdateLanguage()
  const deleteLang = useDeleteLanguage()

  const [manage, setManage] = useState(false)
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  const addOpen = params.get('create') === '1'
  function setAddOpen(value: boolean) {
    setParams(current => {
      const next = new URLSearchParams(current)
      if (value) next.set('create', '1')
      else next.delete('create')
      return next
    }, { replace: true })
  }
  const sortingArea = useRef<HTMLUListElement>(null)

  const list = languages ?? []
  const visible = list.filter(lang => [langName(t, lang.code, lang.name), lang.native_name, langName(t, lang.native_language.code, lang.native_language.name), ...lang.helper_languages.map(h => langName(t, h.code, h.name))].join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  const catalogList = catalog ?? []
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const keepInsideShelf: Modifier = ({ transform, activeNodeRect }) => {
    const bounds = sortingArea.current?.getBoundingClientRect()
    if (!bounds || !activeNodeRect) return transform
    const inset = 6
    return {
      ...transform,
      x: Math.max(bounds.left + inset - activeNodeRect.left, Math.min(transform.x, bounds.right - inset - activeNodeRect.right)),
      y: Math.max(bounds.top + inset - activeNodeRect.top, Math.min(transform.y, bounds.bottom - inset - activeNodeRect.bottom)),
    }
  }

  function open(lang: Language) {
    const slug = courseSlug(lang)
    setSelectedCourseSlug(slug)
    navigate(`/languages/${slug}/today`)
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = list.findIndex((l) => l.id === active.id)
    const newIndex = list.findIndex((l) => l.id === over.id)
    const reordered = arrayMove(list, oldIndex, newIndex)
    reordered.forEach((lang, pos) => {
      if (lang.order_index !== pos) updateLang.mutate({ id: lang.id, data: { order_index: pos } })
    })
  }

  async function remove(lang: Language) {
    const ok = await confirm({
      message: t('languages.deleteConfirm', { name: lang.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    })
    if (ok) deleteLang.mutate(lang.id)
  }

  // Hedef ve ana dil icin tum katalog (standart diller) secilebilir.
  const targetOptions = catalogList

  return (
    <div className="space-y-6">
      <div className="notebook-library-header flex items-start justify-between gap-4">
        <div>
          <h1 className="desk-title">
            {t('desk.notebooks')}
          </h1>
          <p className="mt-2 text-sm text-slate-500">{t('picker.intro')}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {list.length > 0 && (
            <button onClick={() => setManage((m) => !m)} className="btn-ghost px-3 py-2">
              {manage ? t('languages.done') : t('languages.manage')}
            </button>
          )}
          <button onClick={() => setAddOpen(true)} className="btn-primary px-3 py-2">
            + {t('picker.create')}
          </button>
        </div>
      </div>

      {!manage && list.length > 0 && <div className="library-toolbar"><SearchField aria-label={t('picker.search')} placeholder={t('picker.search')} value={search} onChange={e => setSearch(e.target.value)}/><span>{visible.length} / {list.length}</span></div>}
      {(updateLang.isError || deleteLang.isError) && <p role="alert" className="text-rose-700">{t('desk.saveError')}</p>}

      {isLoading ? (
        <LoadingState label={t('common.loading')} />
      ) : isError ? <div className="usability-empty" role="alert"><p>{t('desk.loadError')}</p><button className="btn-secondary" onClick={() => void refetch()}>{t('insights.retry')}</button></div> : list.length === 0 ? (
        <div className="card mx-auto w-full max-w-2xl flex flex-col items-center gap-1 border-dashed bg-white/50 p-10 text-center">
          <p className="text-slate-400">{t('languages.empty')}</p>
          <button className="btn-primary mt-4" onClick={() => setAddOpen(true)}>{t('picker.create')}</button>
        </div>
      ) : manage ? (
        <section className="notebook-organizer">
        <div className="notebook-organizer-heading"><span>{t('languages.organize')}</span><p>{t('languages.reorderHint')}</p></div>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[keepInsideShelf]}
          autoScroll={false}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={list.map((l) => l.id)} strategy={rectSortingStrategy}>
            <ul ref={sortingArea} className="notebook-organizer-grid">
              {list.map((lang) => (
                <SortableLangCard
                  key={lang.id}
                  lang={lang}
                  onDelete={() => remove(lang)}
                />
              ))}
            </ul>
          </SortableContext>

        </DndContext>
        </section>
      ) : visible.length === 0 ? <div className="usability-empty"><p>{t('usability.noMatches')}</p><button className="btn-secondary" onClick={() => setSearch('')}>{t('usability.clearFilters')}</button></div> : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {visible.map((lang) => (
            <li
              key={lang.id}
              data-color={lang.color ?? 'sage'}
              className={`desk-cover ${getSelectedCourseSlug() === courseSlug(lang) ? 'is-current' : ''}`}
            >
              <button className="desk-cover-open" onClick={() => open(lang)}><span className="notebook-bookmark" aria-hidden="true">{getSelectedCourseSlug() === courseSlug(lang) && <svg className="notebook-current-check" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 8 3 3 7-7"/></svg>}</span><Monogram code={lang.code} />
              <div className="min-w-0 w-full flex-1">
                <div className="truncate font-serif text-xl text-slate-800">
                  {langName(t, lang.code, lang.name)}
                </div>
                <div className="truncate text-sm text-slate-500">{lang.native_name}</div>
                <CourseMeta lang={lang} /><CoverCounts id={lang.id}/>
                {getSelectedCourseSlug() === courseSlug(lang) && <span className="sr-only">{t('usability.openNotebook')}</span>}
              </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {addOpen && (
        <Modal className="notebook-course-dialog" maxWidth="max-w-xl" title={t('picker.create')} onClose={() => { setAddOpen(false); createLang.reset() }}>
          <p className="mb-5 text-sm leading-relaxed text-slate-500">{t('picker.setupHint')}</p>
          <CourseForm
            targetOptions={targetOptions}
            catalog={catalogList}
            submitLabel={t('picker.create')}
            submitting={createLang.isPending}
            error={createLang.error}
            onSubmit={(data) => createLang.mutate(data, { onSuccess: (course) => { createLang.reset(); open(course) } })}
          />
        </Modal>
      )}


    </div>
  )
}

function CourseMeta({ lang }: { lang: Language }) {
  const { t } = useTranslation()
  const nativeName = langName(t, lang.native_language.code, lang.native_language.native_name)
  const helpers = lang.helper_languages.map((h) => langName(t, h.code, h.name)).join(', ')
  return (
    <div className="mt-0.5 whitespace-normal break-words text-xs text-slate-400">
      <div>{t('languages.nativeLabel')}: {nativeName}</div>
      {helpers && <div className="mt-1">{t('languages.helperLabel')}: {helpers}</div>}
    </div>
  )
}

// ---- Kurs formu (hedef + ana dil + yardimci diller) ----

function CourseForm({
  targetOptions,
  catalog,
  submitLabel,
  submitting,
  error,
  onSubmit,
}: {
  targetOptions: LanguageBrief[]
  catalog: LanguageBrief[]
  submitLabel: string
  submitting: boolean
  error: unknown
  onSubmit?: (data: CourseInput) => void
}) {
  const { t } = useTranslation()

  const [target, setTarget] = useState<LangRef | null>(null)
  const [color, setColor] = useState<Language['color']>('sage')
  const [native, setNative] = useState<LangRef | null>(null)
  const [helpers, setHelpers] = useState<(LangRef | null)[]>([])

  function refValid(ref: LangRef | null): boolean {
    return ref != null && (ref.id != null || !!(ref.code && ref.code.trim()))
  }

  function cleanHelpers(): LangRef[] {
    return helpers.filter(refValid) as LangRef[]
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!refValid(native)) return
    if (!refValid(target) || !onSubmit) return
    onSubmit({ target: target!, native: native!, helpers: cleanHelpers(), color })
  }

  function addHelper() {
    if (helpers.length < MAX_HELPERS) setHelpers((h) => [...h, null])
  }

  return (
    <form onSubmit={submit} className="notebook-course-form">
      <fieldset className="notebook-color-picker">
        <legend className="field-label">{t('languages.coverColor')}</legend>
        <div>{(['sage', 'sand', 'blue'] as const).map(tone => <label key={tone} data-color={tone}>
          <input type="radio" name="cover-color" value={tone} checked={color === tone} onChange={() => setColor(tone)}/>
          <span className="notebook-color-swatch" aria-hidden="true"/>
          <span>{t(`languages.colors.${tone}`)}</span>
        </label>)}</div>
      </fieldset>

        <div className="block">
          <span className="field-label">
            {t('languages.targetLang')}
            <span className="text-sage-500"> *</span>
          </span>
          <LangPicker labelText={t('languages.targetLang')} options={targetOptions} value={target} onChange={setTarget} />
        </div>


      <div className="block">
        <span className="field-label">
          {t('languages.nativeLang')}
          <span className="text-sage-500"> *</span>
        </span>
        <LangPicker labelText={t('languages.nativeLang')} options={catalog} value={native} onChange={setNative} />
      </div>

      <div className="block">
        <span className="field-label">{t('languages.helperLangs')}</span>
        <div className="space-y-2">
          {helpers.map((h, i) => (
            <div key={i} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <LangPicker
                  options={catalog}
                  value={h}
                  onChange={(v) => setHelpers((arr) => arr.map((x, j) => (j === i ? v : x)))}
                />
              </div>
              <button
                type="button"
                onClick={() => setHelpers((arr) => arr.filter((_, j) => j !== i))}
                className="btn-icon-danger mt-1"
                title={t('common.delete')}
              >
                ✕
              </button>
            </div>
          ))}
          {helpers.length < MAX_HELPERS && (
            <button type="button" onClick={addHelper} className="btn-ghost text-sm">
              + {t('languages.addHelper')}
            </button>
          )}
        </div>
      </div>

      {error != null && <p className="text-sm text-red-500">{translateApiError(t, error)}</p>}
      <button type="submit" disabled={submitting || !refValid(native) || !refValid(target)} className="btn-primary w-full">
        {submitLabel}
      </button>
    </form>
  )
}

function SortableLangCard({
  lang,
  onDelete,
}: {
  lang: Language
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: lang.id,
  })
  const style = {
    // Keep the measured size when crossing rows with different content heights.
    transform: CSS.Translate.toString(transform),
    transition: transition ? 'transform 700ms ease' : undefined,
  }

  return (
    <li
      ref={setNodeRef}
      data-color={lang.color ?? 'sage'}
      style={style}
      className={`notebook-organizer-card ${isDragging ? 'is-dragging' : ''}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className="notebook-organizer-grip"
        aria-label={`${t('languages.reorder')}: ${langName(t, lang.code, lang.name)}`}
        title={t('languages.reorder')}
      >
        <svg viewBox="0 0 16 24" width="12" height="18" fill="currentColor" aria-hidden="true">{[6,12,18].map(y => <g key={y}><circle cx="5" cy={y} r="1.3"/><circle cx="11" cy={y} r="1.3"/></g>)}</svg>
      </button>
      <div className="notebook-organizer-content">
        <span className="notebook-organizer-code">{lang.code.slice(0,2)}</span>
        <h2>
          {langName(t, lang.code, lang.name)}
        </h2>
        <CourseMeta lang={lang}/>
      </div>
      <div className="notebook-organizer-actions">
      <button onClick={onDelete} className="notebook-organizer-delete ml-auto" aria-label={`${t('common.delete')}: ${langName(t, lang.code, lang.name)}`} title={t('common.delete')}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg>
      </button>
      </div>
    </li>
  )
}

function Monogram({ code }: { code: string }) {
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded border border-slate-200 text-xs uppercase tracking-wider text-sage-600">
      {code.slice(0, 2)}
    </span>
  )
}

function CoverCounts({id}:{id:number}) {
 const {t}=useTranslation(); const words=useWordCounts(id); const due=useDueWords(id); const topics=useTopicCounts(id);
 return <div className="desk-cover-counts"><span>{words.data?.total ?? '—'} {t('nav.words')}</span><span>{topics.data?.total ?? '—'} {t('nav.topics')}</span><span>{due.data?.length ?? '—'} {t('desk.due')}</span></div>
}
