import { useState } from 'react'
import type { Lesson } from '../api/learningPath'

type Draft = { answer: string; order: number[] }

/** Changes when the page shows something new to work on. */
export function lessonPart({ attempt_id, exercise, stage }: Lesson) {
  return `${attempt_id}:${exercise?.id ?? stage}`
}

/** The sentence being built. A hint puts its words in place; `placedWord` is the one it added last. */
export function useLessonDraft({ exercise, pause }: Lesson) {
  const [draft, setDraft] = useState<Draft>({
    answer: pause?.answer ?? '',
    order: pause?.order.length ? pause.order : (exercise?.placed ?? []),
  })
  const [hintsSeen, setHintsSeen] = useState(exercise?.hints_used)
  const [placedWord, setPlacedWord] = useState<number>()
  if (exercise && exercise.hints_used !== hintsSeen) {
    setHintsSeen(exercise.hints_used)
    if (exercise.placed.length) {
      setDraft((current) => ({ ...current, order: exercise.placed }))
      setPlacedWord(exercise.placed.at(-1))
    }
  }
  function edit(change: (current: Draft) => Draft) {
    setPlacedWord(undefined)
    setDraft(change)
  }
  return { draft, setDraft: edit, placedWord }
}
