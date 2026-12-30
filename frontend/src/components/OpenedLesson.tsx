import { useEffect, useState } from 'react'
import { useLocation, useParams, useSearchParams, type Location } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { learningPathApi, lessonErrorCode, type Lesson } from '../api/learningPath'
import { useCurrentCourse, useLanguageId } from '../hooks/useCurrentCourse'
import { studyMode, type StudyMode } from '../lib/studyMode'
import type { EntryKind } from '../types'
import { LessonRecovery } from './LessonRecovery'
import { LessonSourceRepair } from './LessonSourceRepair'
import { MessageBook } from './NotebookMessage'
import { NotebookLesson } from './NotebookLesson'
import { Preparing } from './Preparing'
import { StudyBackControl } from './StudyBackControl'

/** What the list and the desk hand over when they open a lesson. */
type LessonState = {
  from?: string
  studyTitle?: string
  studyOrigin?: { key: string; url: string; mode?: StudyMode }
} | null

/** Opens the lesson of an entry, or one known by its number, and shows it. */
export function OpenedLesson({
  kind,
  lessonId,
  entryId,
}: {
  kind: EntryKind
  lessonId: number
  entryId: number
}) {
  const { t } = useTranslation()
  const { courseSlug } = useParams()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const id = useLanguageId()
  const course = useCurrentCourse()
  const qc = useQueryClient()
  const [request, setRequest] = useState<{ key: string; model?: string }>(() => ({
    key: crypto.randomUUID(),
  }))
  const [opening, setOpening] = useState(true)
  const [lesson, setLesson] = useState<Lesson | null>(null)
  const [error, setError] = useState('')
  const [repairId, setRepairId] = useState<number | null>(null)
  const [repairOpen, setRepairOpen] = useState(false)
  const isWord = kind === 'word'
  const state = location.state as LessonState
  const fromToday = state?.from === 'today'

  useEffect(() => {
    if (id <= 0) return
    let active = true
    const options = { new_attempt: true, model: request.model }
    qc.fetchQuery({
      queryKey: ['learning-path', id, 'open', kind, lessonId, entryId, request.key],
      queryFn: () =>
        lessonId > 0
          ? learningPathApi.openAgain(id, lessonId, options)
          : learningPathApi.open(
              id,
              kind === 'word' ? { word_id: entryId } : { topic_id: entryId },
              options,
            ),
      staleTime: 0,
      retry: false,
    })
      .then((value) => {
        if (!active) return
        setLesson(value)
        void qc.invalidateQueries({ queryKey: ['languages', id] })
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
    return () => {
      active = false
    }
  }, [id, kind, lessonId, entryId, qc, request])

  function retry(model?: string) {
    setError('')
    setRepairOpen(false)
    setOpening(true)
    setRequest({ key: crypto.randomUUID(), model })
  }

  const list = listAddress(location, params, lesson)
  const listState = {
    ...(list.scrollKey ? { studyScrollKey: list.scrollKey } : {}),
    ...(fromToday ? { from: 'today' } : {}),
  }
  return (
    <>
      <StudyBackControl
        to={fromToday ? `/languages/${courseSlug}/today` : list.url}
        label={fromToday ? t('quickAdd.backToday') : undefined}
        state={fromToday ? undefined : listState}
      />
      <div className="study-lesson-content">
        {opening ? (
          <Preparing
            art={isWord ? 'words' : 'topics'}
            title={state?.studyTitle || t(isWord ? 'studio.modes.words' : 'studio.modes.topics')}
            text={t('lessonNotebook.preparing')}
          />
        ) : lesson ? (
          <NotebookLesson
            initial={lesson}
            courseId={id}
            langCode={course?.target_language.code ?? 'en'}
            onClose={() =>
              setParams(new URLSearchParams(list.url.split('?')[1]), { state: listState })
            }
          />
        ) : (
          <div className="lesson-open-error">
            <MessageBook art="error" even={false} level="h1" title={t('lessonNotebook.openFailed')}>
              <LessonRecovery
                code={error}
                model={request.model}
                onRetry={retry}
                onRepair={course && repairId ? () => setRepairOpen(true) : undefined}
                allowOtherErrors
              />
            </MessageBook>
          </div>
        )}
        {repairOpen && course && repairId && (
          <LessonSourceRepair
            kind={kind}
            course={course}
            entryId={repairId}
            onClose={() => setRepairOpen(false)}
            onSaved={() => retry(request.model)}
          />
        )}
      </div>
    </>
  )
}

/** The list the lesson was opened from, with its search and page; its scroll position if it is that very one. */
function listAddress(
  { pathname, state }: Location,
  params: URLSearchParams,
  lesson: Lesson | null,
): { url: string; scrollKey?: string } {
  const own = new URLSearchParams(params)
  for (const key of ['lesson', 'word', 'topic']) own.delete(key)
  own.set('mode', studyMode(params.get('mode')) ?? (lesson?.next_review_date ? 'review' : 'learn'))
  const origin = (state as LessonState)?.studyOrigin
  if (origin) {
    const [path, query] = origin.url.split('?')
    const opened = new URLSearchParams(query)
    opened.set('mode', studyMode(opened.get('mode')) ?? origin.mode ?? 'review')
    if (path === pathname && opened.toString() === own.toString())
      return { url: origin.url, scrollKey: origin.key }
  }
  return { url: `${pathname}?${own}` }
}
