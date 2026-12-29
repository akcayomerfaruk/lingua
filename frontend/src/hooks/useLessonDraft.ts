import { useState } from 'react'
import type { ContextLesson } from '../api/learningPath'

type Draft = { answer: string; order: number[] }

export function lessonQuestion(lesson: ContextLesson) {
  return (
    lesson.exercise?.question_id ??
    JSON.stringify([
      lesson.stage,
      lesson.exercise?.translation,
      lesson.exercise?.tokens,
      lesson.progress,
    ])
  )
}

/** The sentence being built. A hint puts its words in place; `placedWord` is the one it added last. */
export function useLessonDraft(exercise: ContextLesson['exercise']) {
  const [draft, setDraft] = useState<Draft>({ answer: '', order: exercise?.placed ?? [] })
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
