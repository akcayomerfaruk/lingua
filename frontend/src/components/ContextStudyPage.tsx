import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { learningPathApi, lessonErrorCode, type ContextLesson } from '../api/learningPath'
import { wordsApi } from '../api/words'
import { topicsApi } from '../api/topics'
import { ApiError } from '../api/client'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { studyMode, type StudyMode } from '../lib/studyMode'
import { StudyBackControl } from './StudyBackControl'
import { StudyPageHeading } from './StudyPageHeading'
import { NotebookLesson } from './NotebookLesson'
import { NotebookMessage } from './NotebookMessage'
import { LessonRecovery } from './LessonRecovery'
import { Modal } from './Modal'
import { StudyModeChoice } from './StudyModeChoice'
import { ListPagination, type ListPageSize } from './ListPagination'
import { LoadingBar, LoadingState } from './LoadingBar'
import { QuickAddButton, QuickAddPanel } from './QuickAddPanel'
import { FilterChip } from './NotebookListControls'
import { useWordCounts } from '../hooks/useWords'
import { useTopicCounts } from '../hooks/useTopics'
import { NavigationIcon } from './NavigationIcon'
import SearchField from './SearchField'
import { ReadingSelect } from './ReadingSelect'
import { useDailyActivity } from '../hooks/useStats'
import { localDayKey } from '../lib/localDayKey'
import { PARTS_OF_SPEECH, WORD_LEVELS } from '../lib/wordOptions'
import type { DayEntry } from '../types'

type Kind = 'word' | 'topic'
type Entry = Pick<DayEntry, 'id' | 'title' | 'detail' | 'part'> & { level: string | null }

export function ContextStudyPage({ kind }: { kind: Kind }) {
  const { courseSlug } = useParams()
  const [params] = useSearchParams()
  // Search/page changes retain the selector; opening/closing a lesson owns a new workspace.
  const target = params.get('lesson')
    ? `lesson-${params.get('lesson')}`
    : params.get(kind)
      ? `${kind}-${params.get(kind)}`
      : 'picker'
  return <StudyWorkspace key={`${courseSlug}:${kind}:${target}`} kind={kind} />
}

function StudyWorkspace({ kind }: { kind: Kind }) {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const id = useLanguageId()
  const course = useCurrentCourse()
  const { courseSlug } = useParams()
  const [params, setParams] = useSearchParams()
  const lessonId = Number(params.get('lesson'))
  const entryId = Number(params.get(kind))
  const chosenMode = studyMode(params.get('mode'))
  const [openedMode, setOpenedMode] = useState<StudyMode | null>(null)
  const mode = chosenMode ?? openedMode ?? 'review'
  const todayFilter = params.get('filter') === 'today'
  const pendingOnly = mode === 'learn' && params.get('filter') === 'due'
  const fromToday = (location.state as { from?: string } | null)?.from === 'today'
  const search = params.get('q') ?? ''
  const level = WORD_LEVELS.find((level) => level === params.get('level'))
  const part =
    kind === 'word' ? PARTS_OF_SPEECH.find((part) => part === params.get('pos')) : undefined
  const requestedPage = Number(params.get('page'))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const requestedSize = Number(params.get('size'))
  const pageSize = (
    [5, 10, 25, 50, 100].includes(requestedSize) ? requestedSize : 10
  ) as ListPageSize
  const [debounced, setDebounced] = useState(search)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])
  const [openingRequest, setOpeningRequest] = useState<{ key: string; model?: string }>(() => ({
    key: crypto.randomUUID(),
  }))
  const [error, setError] = useState('')
  const [repairId, setRepairId] = useState<number | null>(null)
  const [repairOpen, setRepairOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [lesson, setLesson] = useState<ContextLesson | null>(null)
  const [opening, setOpening] = useState(lessonId > 0 || entryId > 0)
  const grid = useRef<HTMLDivElement>(null)
  const focusPage = useRef(false)
  const savedTerm = useRef<string | null>(null)
  const qc = useQueryClient()
  const base = `/languages/${courseSlug}`
  const isWord = kind === 'word'
  const isLesson = lessonId > 0 || entryId > 0
  const day = localDayKey(new Date())
  const pendingGroup = isWord ? 'word_learning' : 'topic_learning'
  const pending = useQuery({
    queryKey: ['languages', id, 'agenda', pendingGroup, day, 1, 1],
    queryFn: () => learningPathApi.agenda(id, pendingGroup),
    enabled: !isLesson && mode === 'learn',
  })
  // Opened without a choice: reviews come first, but with none due the page starts at new material.
  const resolvingMode = !isLesson && !chosenMode && !openedMode && !todayFilter
  const reviewGroup = isWord ? 'word_review' : 'topic_review'
  const due = useQuery({
    queryKey: ['languages', id, 'agenda', reviewGroup, day, 1, 1],
    queryFn: () => learningPathApi.agenda(id, reviewGroup),
    enabled: resolvingMode && id > 0,
    retry: false,
  })
  if (resolvingMode && !due.isPending && !due.isFetching)
    setOpenedMode(due.data?.total === 0 ? 'learn' : 'review')
  const wordCounts = useWordCounts(isWord && !isLesson ? id : 0)
  const topicCounts = useTopicCounts(!isWord && !isLesson ? id : 0)
  const notebookTotal = (isWord ? wordCounts : topicCounts).data?.total
  const reviewDay = mode === 'review' ? day : undefined
  const entries = useQuery({
    queryKey: [
      'learning-path',
      id,
      'picker',
      kind,
      mode,
      debounced,
      page,
      pageSize,
      level,
      part,
      pendingOnly,
      reviewDay,
    ],
    queryFn: async () => {
      if (isWord) {
        const result = await wordsApi.page(id, {
          page,
          page_size: pageSize,
          search: debounced,
          sort: 'term_asc',
          statuses:
            mode === 'review' ? ['reviewing'] : pendingOnly ? ['learning'] : ['new', 'learning'],
          due_only: mode === 'review',
          level,
          part_of_speech: part,
        })
        return {
          ...result,
          items: result.items.map(
            (word) =>
              ({
                id: word.id,
                title: word.term,
                detail: word.primary_meaning,
                level: word.level,
                part: word.part_of_speech,
              }) as Entry,
          ),
        }
      }
      const result = await topicsApi.page(id, page, pageSize, debounced, mode, {
        level,
        status: pendingOnly ? 'learning' : undefined,
      })
      return {
        ...result,
        items: result.items.map(
          (topic) =>
            ({
              id: topic.id,
              title: topic.title,
              detail: topic.description,
              level: topic.level,
            }) as Entry,
        ),
      }
    },
    enabled: !isLesson && !todayFilter && !resolvingMode,
    placeholderData: keepPreviousData,
  })
  const activity = useDailyActivity(id, todayFilter && !isLesson ? day : '')
  const history = activity.data
  const activityKind = mode === 'review' ? 'reviewed' : 'learned'
  const historyItems: Entry[] = history?.[`${activityKind}_${isWord ? 'words' : 'topics'}`] ?? []
  const needle = debounced.trim().toLocaleLowerCase(i18n.language)
  const matching = historyItems
    .filter(
      (entry) =>
        (!level || entry.level === level) &&
        (!part || entry.part === part) &&
        (!needle ||
          [entry.title, entry.detail].some((text) =>
            text?.toLocaleLowerCase(i18n.language).includes(needle),
          )),
    )
    .sort(
      (left, right) => left.title.localeCompare(right.title, i18n.language) || left.id - right.id,
    )
  const data = todayFilter
    ? {
        items: matching.slice((page - 1) * pageSize, page * pageSize),
        total: matching.length,
        total_pages: Math.ceil(matching.length / pageSize),
      }
    : entries.data
  const currentQuery = todayFilter ? activity : entries
  const fetching = currentQuery.isFetching || search !== debounced
  const emptyMessage =
    search || level || part
      ? isWord
        ? 'words.noResults'
        : 'path.noTopicResults'
      : todayFilter
        ? isWord
          ? mode === 'review'
            ? 'studySelection.noReviewsToday'
            : 'studySelection.noLearningToday'
          : mode === 'review'
            ? 'studySelection.noTopicReviewsToday'
            : 'studySelection.noTopicLearningToday'
        : mode === 'learn'
          ? 'studySelection.emptyLearn'
          : isWord
            ? 'studySelection.noDueWords'
            : 'studySelection.emptyReview'
  const totalPages = data?.total_pages
  useEffect(() => {
    if (
      totalPages !== undefined &&
      !currentQuery.isPending &&
      !currentQuery.isPlaceholderData &&
      page > Math.max(1, totalPages)
    ) {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.set('page', String(Math.max(1, totalPages)))
          return next
        },
        { replace: true, state: location.state },
      )
    }
    if (focusPage.current && !fetching) {
      focusPage.current = false
      grid.current?.focus({ preventScroll: true })
    }
  }, [
    totalPages,
    currentQuery.isPending,
    currentQuery.isPlaceholderData,
    fetching,
    page,
    setParams,
    location.state,
  ])
  useEffect(() => {
    if (addOpen || !savedTerm.current) return
    const term = savedTerm.current
    savedTerm.current = null
    // The saved form's navigation blocker is removed when its dialog unmounts.
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('q', term)
        for (const key of ['page', 'level', 'pos']) next.delete(key)
        return next
      },
      { replace: true, state: location.state },
    )
  }, [addOpen, setParams, location.state])
  function retryOpening(model?: string) {
    setError('')
    setRepairOpen(false)
    setOpening(true)
    setOpeningRequest({ key: crypto.randomUUID(), model })
  }
  useEffect(() => {
    let active = true
    if (isLesson && id > 0) {
      const options = { new_attempt: true, text_model: openingRequest.model }
      qc.fetchQuery({
        queryKey: ['learning-path', id, 'open', kind, lessonId, entryId, openingRequest.key],
        queryFn: () =>
          lessonId > 0
            ? learningPathApi.open(id, lessonId, options)
            : learningPathApi.create(id, {
                ...options,
                ...(isWord ? { word_id: entryId } : { topic_id: entryId }),
              }),
        staleTime: 0,
        retry: false,
      })
        .then((value) => {
          if (active) {
            setLesson(value)
            void qc.invalidateQueries({ queryKey: ['languages', id] })
          }
        })
        .catch((cause) => {
          if (!active) return
          setError(lessonErrorCode(cause))
          const sourceId =
            cause instanceof ApiError
              ? (cause.detail as { entry_id?: unknown } | undefined)?.entry_id
              : undefined
          setRepairId(typeof sourceId === 'number' ? sourceId : entryId > 0 ? entryId : null)
        })
        .finally(() => {
          if (active) setOpening(false)
        })
    }
    return () => {
      active = false
    }
    // Translation changes must not reopen a finished lesson or discard its state.
  }, [id, kind, lessonId, entryId, isLesson, isWord, qc, openingRequest])
  function update(values: Record<string, string | null>, replace = false) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      { replace, state: location.state },
    )
  }
  const pickerParams = new URLSearchParams(params)
  for (const key of ['lesson', 'word', 'topic']) pickerParams.delete(key)
  pickerParams.set(
    'mode',
    studyMode(params.get('mode')) ?? (lesson && lesson.review_stage > 0 ? 'review' : 'learn'),
  )
  const origin = (
    location.state as { studyOrigin?: { key: string; url: string; mode?: StudyMode } } | null
  )?.studyOrigin
  const originParams = new URLSearchParams(origin?.url.split('?')[1])
  originParams.set('mode', studyMode(originParams.get('mode')) ?? origin?.mode ?? 'review')
  const pickerUrl =
    origin?.url.split('?')[0] === location.pathname &&
    originParams.toString() === pickerParams.toString()
      ? origin.url
      : `${location.pathname}?${pickerParams}`
  const returnState = {
    ...(origin?.url === pickerUrl ? { studyScrollKey: origin.key } : {}),
    ...(fromToday ? { from: 'today' } : {}),
  }
  function closeLesson() {
    setParams(new URLSearchParams(pickerUrl.split('?')[1]), { state: returnState })
  }
  function changeMode(value: StudyMode) {
    update({ mode: value, page: null, filter: todayFilter ? 'today' : null })
  }
  function changePage(value: number) {
    focusPage.current = true
    grid.current?.focus({ preventScroll: true })
    update({ page: value > 1 ? String(value) : null })
  }
  function onEntryCreated(term: string) {
    if (mode === 'learn' && !pendingOnly && !todayFilter) savedTerm.current = term
  }
  function start(entry: Entry) {
    const next = new URLSearchParams(params)
    next.delete('lesson')
    next.set(kind, String(entry.id))
    next.set('mode', mode)
    setParams(next, {
      state: {
        ...(fromToday ? { from: 'today' } : {}),
        studyTitle: entry.title,
        studyOrigin: { key: location.key, url: location.pathname + location.search, mode },
      },
    })
  }
  return (
    <div
      className={`learning-path study-directory${isLesson ? '' : ' study-preparation'}`}
      data-study-mode={isWord ? 'vocabulary' : 'topics'}
    >
      <StudyBackControl
        to={fromToday ? `${base}/today` : isLesson ? pickerUrl : `${base}/study`}
        label={fromToday ? t('quickAdd.backToday') : undefined}
        state={!fromToday && isLesson ? returnState : undefined}
      />
      {isLesson ? (
        <div className="study-lesson-content">
          {opening ? (
            <section className="studio-paper lesson-preparing" role="status">
              <h1 className="desk-title">
                {(location.state as { studyTitle?: string } | null)?.studyTitle ||
                  t(isWord ? 'studio.modes.words' : 'studio.modes.topics')}
              </h1>
              <p>{t('lessonNotebook.preparing')}</p>
              <LoadingState label={t('lessonNotebook.preparing')} />
            </section>
          ) : lesson ? (
            <NotebookLesson
              initial={lesson}
              courseId={id}
              langCode={course?.target_language.code ?? 'en'}
              onClose={closeLesson}
            />
          ) : (
            <LessonOpenError
              code={error}
              model={openingRequest.model}
              onRetry={retryOpening}
              onRepair={course && repairId ? () => setRepairOpen(true) : undefined}
            />
          )}
          {repairOpen && course && repairId && (
            <LessonSourceRepair
              kind={kind}
              course={course}
              entryId={repairId}
              onClose={() => setRepairOpen(false)}
              onSaved={() => retryOpening(openingRequest.model)}
            />
          )}
        </div>
      ) : (
        <>
          <StudyPageHeading
            title={t(isWord ? 'studio.modes.words' : 'studio.modes.topics')}
            description={t(isWord ? 'lessonNotebook.wordIntro' : 'lessonNotebook.topicIntro')}
            icon={isWord ? 'words' : 'topics'}
          />
          {resolvingMode ? (
            <LoadingState label={t('common.loading')} />
          ) : (
            <div className="study-picker-sheet">
              <StudyModeChoice mode={mode} onChange={changeMode} />
              <section className="studio-paper vocabulary-picker">
                <div className="path-heading">
                  <div>
                    <h2>{t(isWord ? 'path.chooseWord' : 'path.chooseTopic')}</h2>
                    <p className="lesson-picker-description">
                      {t(
                        mode === 'review'
                          ? 'lessonNotebook.reviewIntro'
                          : isWord
                            ? 'lessonNotebook.learnWordIntro'
                            : 'lessonNotebook.learnTopicIntro',
                      )}
                    </p>
                  </div>
                  <div className="study-word-actions">
                    <QuickAddButton
                      label={t(isWord ? 'words.add' : 'topics.add')}
                      onClick={() => setAddOpen(true)}
                    />
                  </div>
                </div>
                <div className="study-search-row">
                  <SearchField
                    value={search}
                    onChange={(event) =>
                      update({ q: event.target.value || null, page: null }, true)
                    }
                    placeholder={t(isWord ? 'words.searchPlaceholder' : 'usability.searchTopics')}
                    aria-label={t(isWord ? 'words.searchPlaceholder' : 'usability.searchTopics')}
                  />
                  <div className="study-search-options">
                    <ReadingSelect
                      label={t('words.fields.level')}
                      value={level ?? ''}
                      options={[
                        { value: '', label: t('studySelection.allLevels') },
                        ...WORD_LEVELS.map((value) => ({ value, label: value })),
                      ]}
                      onChange={(value) => update({ level: value || null, page: null })}
                    />
                    {isWord && (
                      <ReadingSelect
                        label={t('words.fields.part_of_speech')}
                        value={part ?? ''}
                        options={[
                          { value: '', label: t('studySelection.allParts') },
                          ...PARTS_OF_SPEECH.map((value) => ({
                            value,
                            label: t(`words.partsOfSpeech.${value}`),
                          })),
                        ]}
                        onChange={(value) => update({ pos: value || null, page: null })}
                      />
                    )}
                  </div>
                  <div className="study-activity-filters">
                    {mode === 'learn' && (
                      <FilterChip
                        active={pendingOnly}
                        onClick={() => update({ filter: pendingOnly ? null : 'due', page: null })}
                      >
                        {t('quickAdd.pending', {
                          count:
                            pending.data?.total ?? (pendingOnly ? (entries.data?.total ?? 0) : 0),
                        })}
                        {pendingOnly && <span aria-hidden="true"> ×</span>}
                      </FilterChip>
                    )}
                    <FilterChip
                      active={todayFilter}
                      onClick={() => update({ filter: todayFilter ? null : 'today', page: null })}
                    >
                      {t(
                        mode === 'review'
                          ? 'studySelection.reviewedToday'
                          : 'studySelection.learnedToday',
                      )}
                    </FilterChip>
                  </div>
                </div>
                <LoadingBar
                  active={fetching && !currentQuery.isPending}
                  label={t('common.loading')}
                />
                <div ref={grid} tabIndex={-1} className="study-picker-grid" aria-busy={fetching}>
                  {currentQuery.isPending ? (
                    <LoadingState label={t('common.loading')} />
                  ) : currentQuery.isError ? (
                    <NotebookMessage art="error" role="alert" inset text={t('path.error')}>
                      <button className="btn-secondary" onClick={() => void currentQuery.refetch()}>
                        {t('insights.retry')}
                      </button>
                    </NotebookMessage>
                  ) : data?.items.length ? (
                    data.items.map((entry) => (
                      <article
                        className={`notebook-entry-card study-picker-fiche ${mode === 'learn' ? 'is-learning' : ''}`}
                        key={entry.id}
                      >
                        <div className="study-fiche-copy">
                          <div className="study-fiche-top">
                            <strong lang={course?.target_language.code}>{entry.title}</strong>
                            {entry.level && <span className="lesson-level">{entry.level}</span>}
                          </div>
                          {entry.part && (
                            <small>
                              {t(`words.partsOfSpeech.${entry.part}`, { defaultValue: entry.part })}
                            </small>
                          )}
                          <p>{entry.detail || '—'}</p>
                        </div>
                        <footer>
                          <button
                            type="button"
                            className="study-fiche-action"
                            disabled={fetching}
                            aria-label={`${t(mode === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}: ${entry.title}`}
                            onClick={() => start(entry)}
                          >
                            {t(mode === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}
                            <NavigationIcon name="forward" />
                          </button>
                        </footer>
                      </article>
                    ))
                  ) : (
                    <NotebookMessage
                      art={
                        search || level || part || todayFilter
                          ? 'search'
                          : isWord
                            ? 'words'
                            : 'topics'
                      }
                      role="status"
                      inset
                      title={t(emptyMessage)}
                    >
                      {notebookTotal === 0 && !todayFilter && !search && !level && !part && (
                        <QuickAddButton
                          label={t(isWord ? 'quickAdd.firstWord' : 'quickAdd.firstTopic')}
                          onClick={() => setAddOpen(true)}
                        />
                      )}
                    </NotebookMessage>
                  )}
                </div>
                {!!data?.total && (
                  <ListPagination
                    kind={isWord ? 'words' : 'topics'}
                    page={page}
                    shownPage={currentQuery.isPlaceholderData ? entries.data?.page : page}
                    pageSize={pageSize}
                    total={data.total}
                    totalPages={data.total_pages}
                    onPage={changePage}
                    onPageSize={(value) => update({ size: String(value), page: null })}
                    hideSinglePageNav
                  />
                )}
              </section>
            </div>
          )}
        </>
      )}
      {addOpen && course && (
        <QuickAddPanel
          course={course}
          kind={kind}
          onClose={() => setAddOpen(false)}
          onCreated={onEntryCreated}
        />
      )}
    </div>
  )
}

function LessonOpenError({
  code,
  model,
  onRetry,
  onRepair,
}: {
  code: string
  model?: string
  onRetry: (model?: string) => void
  onRepair?: () => void
}) {
  const { t } = useTranslation()
  const title = useId()
  return (
    <section className="studio-paper lesson-open-error" aria-labelledby={title}>
      <span className="lesson-open-error-symbol" aria-hidden="true">
        <svg
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M31 20c-5-4-12-5-21-3v31c9-2 16-1 21 3 5-4 12-5 21-3V32M31 20v31M14 11l3 1M8 8l-2-2" />
          <path d="M35 18c2-1 4-2 6-2" />
          <circle cx="49" cy="17" r="10" />
          <path d="M49 12v6m0 4h.01" />
        </svg>
      </span>
      <h1 id={title}>{t('lessonNotebook.openFailed')}</h1>
      <LessonRecovery
        code={code}
        model={model}
        onRetry={onRetry}
        onRepair={onRepair}
        allowOtherErrors
      />
    </section>
  )
}

function LessonSourceRepair({
  kind,
  course,
  entryId,
  onClose,
  onSaved,
}: {
  kind: Kind
  course: NonNullable<ReturnType<typeof useCurrentCourse>>
  entryId: number
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const isWord = kind === 'word'
  const title = t(isWord ? 'lessonNotebook.addMeaning' : 'lessonNotebook.addDescription')
  async function save() {
    const value = text.trim()
    if (!value || saving) return
    setSaving(true)
    setFailed(false)
    try {
      if (isWord) {
        const word = await wordsApi.get(course.id, entryId)
        const meaning = { language_id: course.native_language.id, value }
        await wordsApi.update(course.id, entryId, {
          meanings: [
            ...word.meanings.filter((item) => item.language_id !== meaning.language_id),
            meaning,
          ],
        })
      } else {
        await topicsApi.update(course.id, entryId, { description: value })
      }
      void qc.invalidateQueries({ queryKey: ['learning-path', course.id] })
      void qc.invalidateQueries({ queryKey: [isWord ? 'words' : 'topics'] })
      onSaved()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal title={title} onClose={onClose} busy={saving} inertBackground>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <label>
          <span className="field-label">
            {isWord
              ? t('words.meaningIn', { lang: course.native_language.native_name })
              : t('topics.descPlaceholder')}
          </span>
          {isWord ? (
            <input
              className="input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
            />
          ) : (
            <textarea
              className="input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={4}
              maxLength={4000}
              required
            />
          )}
        </label>
        {failed && <p role="alert">{t('desk.saveError')}</p>}
        <div className="path-actions justify-end">
          <button type="submit" className="btn-primary" disabled={!text.trim() || saving}>
            {t(saving ? 'common.saving' : 'common.save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
