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

export function useLessonDraft() {
  const [draft, setDraft] = useState<Draft>({ answer: '', order: [] })
  return { draft, setDraft }
}
