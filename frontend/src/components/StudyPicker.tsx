import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { learningPathApi } from '../api/learningPath'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { useStudyEntries, type StudyEntry } from '../hooks/useStudyEntries'
import { useTopicCounts } from '../hooks/useTopics'
import { useWordCounts } from '../hooks/useWords'
import { LEVELS, PARTS_OF_SPEECH } from '../lib/entryOptions'
import { localDayKey } from '../lib/localDayKey'
import type { ListPageSize } from '../lib/pageSizes'
import { studyMode, type StudyMode } from '../lib/studyMode'
import type { EntryKind } from '../types'
import { ListPagination } from './ListPagination'
import { LoadingBar, LoadingState } from './LoadingBar'
import { NavigationIcon } from './NavigationIcon'
import { NotebookMessage } from './NotebookMessage'
import { QuickAddButton, QuickAddPanel } from './QuickAddPanel'
import { ReadingSelect } from './ReadingSelect'
import SearchField from './SearchField'
import { StudyBackControl } from './StudyBackControl'
import { StudyPageHeading } from './StudyPageHeading'
import { StudyModeTabs } from './StudyTabs'

/** The words or topics to study. The address holds the tab, the search and the page. */
export function StudyPicker({ kind }: { kind: EntryKind }) {
  const { t } = useTranslation()
  const location = useLocation()
  const { courseSlug } = useParams()
  const [params, setParams] = useSearchParams()
  const id = useLanguageId()
  const course = useCurrentCourse()
  const isWord = kind === 'word'
  const base = `/languages/${courseSlug}`
  const fromToday = (location.state as { from?: string } | null)?.from === 'today'

  const chosenMode = studyMode(params.get('mode'))
  const [openedMode, setOpenedMode] = useState<StudyMode | null>(null)
  const mode = chosenMode ?? openedMode ?? 'review'
  // Opened without a choice: reviews come first, but with none due the page starts at new material.
  const resolvingMode = !chosenMode && !openedMode
  const reviewGroup = isWord ? 'word_review' : 'topic_review'
  const due = useQuery({
    queryKey: ['languages', id, 'agenda', reviewGroup, localDayKey(new Date()), 1, 1],
    queryFn: () => learningPathApi.agenda(id, reviewGroup),
    enabled: resolvingMode && id > 0,
    retry: false,
  })
  if (resolvingMode && !due.isPending && !due.isFetching)
    setOpenedMode(due.data?.total === 0 ? 'learn' : 'review')

  const search = params.get('q') ?? ''
  const level = LEVELS.find((level) => level === params.get('level'))
  const part = isWord ? PARTS_OF_SPEECH.find((part) => part === params.get('pos')) : undefined
  const requestedPage = Number(params.get('page'))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const requestedSize = Number(params.get('size'))
  const pageSize = (
    [5, 10, 25, 50, 100].includes(requestedSize) ? requestedSize : 10
  ) as ListPageSize
  const { entries, fetching } = useStudyEntries({
    courseId: id,
    kind,
    mode,
    search,
    page,
    pageSize,
    level,
    part,
    enabled: !resolvingMode,
  })
  const data = entries.data
  const wordCounts = useWordCounts(isWord ? id : 0)
  const topicCounts = useTopicCounts(isWord ? 0 : id)
  const counts = (isWord ? wordCounts : topicCounts).data
  const emptyMessage =
    search || level || part
      ? isWord
        ? 'words.noResults'
        : 'path.noTopicResults'
      : mode === 'learn'
        ? isWord
          ? 'todayAgenda.empty_word_learning'
          : 'todayAgenda.empty_topic_learning'
        : isWord
          ? 'studySelection.noDueWords'
          : 'studySelection.emptyReview'

  const [addOpen, setAddOpen] = useState(false)
  const savedTerm = useRef<string | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const focusPage = useRef(false)
  const lastPage =
    entries.isPending || entries.isPlaceholderData || !data ? null : Math.max(1, data.total_pages)
  useEffect(() => {
    if (lastPage === null || page <= lastPage) return
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('page', String(lastPage))
        return next
      },
      { replace: true, state: location.state },
    )
  }, [lastPage, page, setParams, location.state])
  useEffect(() => {
    if (!focusPage.current || fetching) return
    focusPage.current = false
    grid.current?.focus({ preventScroll: true })
  }, [fetching, page])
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

  function update(values: Record<string, string | null>, replace = false, turning = false) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      // Only turning a page leads to the top; what is done afterwards stays in place.
      { replace, state: { ...location.state, listStart: turning } },
    )
  }
  function changePage(value: number) {
    focusPage.current = true
    grid.current?.focus({ preventScroll: true })
    update({ page: value > 1 ? String(value) : null }, false, true)
  }
  function start(entry: StudyEntry) {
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
    <>
      <StudyBackControl
        to={fromToday ? `${base}/today` : `${base}/study`}
        label={fromToday ? t('quickAdd.backToday') : undefined}
      />
      <div className="study-tabbed">
        <StudyPageHeading
          title={t(isWord ? 'studio.modes.words' : 'studio.modes.topics')}
          description={t(isWord ? 'lessonNotebook.wordIntro' : 'lessonNotebook.topicIntro')}
          icon={isWord ? 'words' : 'topics'}
          tabs={
            <StudyModeTabs
              mode={resolvingMode ? null : mode}
              onChange={(value) => update({ mode: value, page: null, filter: null })}
              disabled={resolvingMode}
            />
          }
        >
          <Link className="btn-secondary spread-action" to={`${location.pathname}/history`}>
            <NavigationIcon name="journal" />
            {t(isWord ? 'lessonHistory.words' : 'lessonHistory.topics')}
          </Link>
        </StudyPageHeading>
        {resolvingMode ? (
          <section className="studio-paper vocabulary-picker">
            <LoadingState label={t('common.loading')} />
          </section>
        ) : (
          <section key={mode} className="studio-paper vocabulary-picker content-appear">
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
                  phoneLabel={t('common.add')}
                  onClick={() => setAddOpen(true)}
                />
              </div>
            </div>
            <div className="study-search-row">
              <SearchField
                value={search}
                onChange={(event) => update({ q: event.target.value || null, page: null }, true)}
                placeholder={t(isWord ? 'words.searchPlaceholder' : 'usability.searchTopics')}
                aria-label={t(isWord ? 'words.searchPlaceholder' : 'usability.searchTopics')}
              />
              <div className="study-search-options">
                <ReadingSelect
                  label={t('words.fields.level')}
                  value={level ?? ''}
                  options={[
                    { value: '', label: t('studySelection.allLevels') },
                    ...LEVELS.map((value) => ({ value, label: value })),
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
            </div>
            <LoadingBar
              active={fetching && !entries.isPending}
              label={t('common.loading')}
              delay={500}
            />
            <div
              ref={grid}
              data-list-start
              tabIndex={-1}
              className="study-picker-grid"
              aria-busy={fetching}
            >
              {entries.isPending ? (
                <LoadingState label={t('common.loading')} />
              ) : entries.isError ? (
                <NotebookMessage art="error" role="alert" inset text={t('path.error')}>
                  <button className="btn-secondary" onClick={() => void entries.refetch()}>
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
                        <strong lang={course?.target_language.code}>
                          <span className="pen-mark">{entry.title}</span>
                        </strong>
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
                  art={search || level || part ? 'search' : isWord ? 'words' : 'topics'}
                  role="status"
                  inset
                  title={t(emptyMessage)}
                >
                  {counts?.total === 0 && !search && !level && !part && (
                    <QuickAddButton
                      label={t(isWord ? 'quickAdd.firstWord' : 'quickAdd.firstTopic')}
                      onClick={() => setAddOpen(true)}
                    />
                  )}
                </NotebookMessage>
              )}
            </div>
            {mode === 'learn' && !!counts?.new && (
              <Link
                className="study-not-started"
                to={`${base}/${isWord ? 'words' : 'topics'}?status=new`}
              >
                {t(isWord ? 'studySelection.notStartedWords' : 'studySelection.notStartedTopics', {
                  count: counts.new,
                })}
                <NavigationIcon name="forward" />
              </Link>
            )}
            {!!data?.total && (
              <ListPagination
                kind={isWord ? 'words' : 'topics'}
                page={page}
                shownPage={entries.isPlaceholderData ? entries.data?.page : page}
                pageSize={pageSize}
                total={data.total}
                totalPages={data.total_pages}
                onPage={changePage}
                onPageSize={(value) => update({ size: String(value), page: null })}
              />
            )}
          </section>
        )}
      </div>
      {addOpen && course && (
        <QuickAddPanel
          course={course}
          kind={kind}
          onClose={() => setAddOpen(false)}
          onCreated={(term) => {
            if (mode === 'learn') savedTerm.current = term
          }}
          startLearning
        />
      )}
    </>
  )
}
