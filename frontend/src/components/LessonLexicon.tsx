import { useCallback, type RefObject } from 'react'
import { readingApi } from '../api/reading'
import type { Collection } from '../hooks/useCollection'
import type { LexiconSource } from '../hooks/useLexicon'
import { TextLexicon } from './TextLexicon'

/** Only marked target-language sentences can become dictionary context, never unsolved tiles. */
export function LessonLexicon({
  courseId,
  container,
  target,
  disabled,
  collection,
}: {
  courseId: number
  container: RefObject<HTMLElement | null>
  target: string
  disabled: boolean
  collection: Collection
}) {
  const sourceOf = useCallback(
    (sentence: HTMLElement): LexiconSource | null => {
      const passage = sentence.textContent ?? ''
      if (Array.from(passage).length > 15000) return null
      return {
        key: passage,
        explain: (selection) => readingApi.explain(courseId, passage, selection),
      }
    },
    [courseId],
  )
  return (
    <TextLexicon
      courseId={courseId}
      container={container}
      target={target}
      disabled={disabled}
      marker="[data-lesson-sentence]"
      sourceOf={sourceOf}
      collection={collection}
    />
  )
}
