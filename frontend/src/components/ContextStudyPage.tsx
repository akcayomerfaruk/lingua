import { useParams, useSearchParams } from 'react-router-dom'
import type { EntryKind } from '../types'
import { OpenedLesson } from './OpenedLesson'
import { StudyPicker } from './StudyPicker'

/** Studying words or topics: the list to choose from, or the lesson named in the address. */
export function ContextStudyPage({ kind }: { kind: EntryKind }) {
  const { courseSlug } = useParams()
  const [params] = useSearchParams()
  const lessonId = Number(params.get('lesson'))
  const entryId = Number(params.get(kind))
  const isLesson = lessonId > 0 || entryId > 0
  const target = lessonId > 0 ? `lesson-${lessonId}` : isLesson ? `entry-${entryId}` : 'picker'
  return (
    <div
      // Searching and turning pages keep the list; opening and closing a lesson start afresh.
      key={`${courseSlug}:${kind}:${target}`}
      className={`learning-path study-directory${isLesson ? '' : ' study-preparation'}`}
      data-study-mode={kind === 'word' ? 'vocabulary' : 'topics'}
    >
      {isLesson ? (
        <OpenedLesson kind={kind} lessonId={lessonId} entryId={entryId} />
      ) : (
        <StudyPicker kind={kind} />
      )}
    </div>
  )
}
