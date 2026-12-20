import type { AgendaGroup, AgendaPage, ContextLesson, LearningPathApi } from '../learningPath'
import { LESSON_GENERATION_TIMEOUT_MS } from '../lessonTimeout'
import { api } from '../client'
import { notAvailable } from './mapping'

const path = (courseId: number) => `/api/notebooks/${courseId}`

type Feedback = NonNullable<ContextLesson['feedback']>
type Judgement = Pick<Feedback, 'verdict' | 'explanation' | 'corrected' | 'checks' | 'issues'>

interface JavaLesson {
  id: number; kind: 'word' | 'topic'; entry_id: number; version: number; attempt_id: string; exercises_ready: boolean
  term: string; meaning: string | null; part_of_speech: string | null; level: string | null
  phonetic: string | null; phonetic_native: string | null; pronunciation_note: string | null
  next_review_date: string | null; stage: 'learn' | 'arrange' | 'write' | 'done'; completed: boolean
  progress: {
    arranged: number; written: number; mistakes: number; hints_used: number; answers_revealed: number
    recall_correct: number; recall_attempts: number
  }
  teaching: ContextLesson['content']['teaching'] | null
  examples: ContextLesson['content']['examples'] | null
  exercise: {
    id: string; translation: string; tokens: string[]; hint: {text: string; steps: string[]; note: string} | null
    revealed: string | null; retry: ContextLesson['retry']; unclear: boolean
    result: {answer: string; judgement: Judgement; expected: string} | null
  } | null
}

const STAGES = {learn: 0, arrange: 1, write: 2, done: 3} as const

function toLesson(lesson: JavaLesson): ContextLesson {
  const {progress, exercise} = lesson
  const result = exercise?.result
  return {
    id: lesson.id,
    word_id: lesson.kind === 'word' ? lesson.entry_id : null,
    topic_id: lesson.kind === 'topic' ? lesson.entry_id : null,
    stage: STAGES[lesson.stage], revision: lesson.version, attempt_id: lesson.attempt_id,
    next_review: lesson.next_review_date,
    // The page only asks whether the entry is already being reviewed.
    review_stage: lesson.next_review_date ? 1 : 0,
    content: {
      kind: lesson.kind, term: lesson.term, meaning: lesson.meaning ?? '', part_of_speech: lesson.part_of_speech ?? '',
      level: lesson.level ?? undefined, phonetic: lesson.phonetic ?? undefined,
      phonetic_native: lesson.phonetic_native ?? undefined, pronunciation_note: lesson.pronunciation_note ?? undefined,
      teaching: lesson.teaching ?? undefined, examples: lesson.examples ?? undefined,
    },
    feedback: result ? {...result.judgement, expected: result.expected}
      : exercise?.unclear ? {verdict: 'uncertain', explanation: ''} : null,
    exercise: exercise && {
      question_id: exercise.id, translation: exercise.translation, tokens: exercise.tokens, revealed: exercise.revealed,
      hint: exercise.hint?.text ?? null, hint_steps: exercise.hint?.steps, hint_note: exercise.hint?.note,
      result: result ? {verdict: result.judgement.verdict, answer: result.answer, token_indexes: []} : null,
    },
    retry: exercise?.retry ?? null,
    progress: [progress.arranged, progress.written], completed: lesson.completed, practice_pending: !lesson.exercises_ready,
    mistakes: progress.mistakes, recall_correct: progress.recall_correct, recall_attempts: progress.recall_attempts,
    hints_used: progress.hints_used, answers_revealed: progress.answers_revealed,
  }
}

async function open(courseId: number, body: {word_id?: number | null; topic_id?: number | null; new_attempt?: boolean; model?: string}) {
  return toLesson(await api.post<JavaLesson>(`${path(courseId)}/lessons`, body, LESSON_GENERATION_TIMEOUT_MS))
}

interface JavaAgendaItem { id: number; name: string; detail: string | null; level: string | null; next_review_date: string | null }
type JavaAgenda = Record<AgendaGroup, {total: number; first: JavaAgendaItem | null}>

// One answer holds all four groups of the "today" page, so requests made together share it.
const agendas = new Map<number, Promise<JavaAgenda>>()

function readAgenda(courseId: number): Promise<JavaAgenda> {
  const running = agendas.get(courseId)
  if (running) return running
  const agenda = api.get<JavaAgenda>(`${path(courseId)}/agenda`).finally(() => agendas.delete(courseId))
  agendas.set(courseId, agenda)
  return agenda
}

// "replace" and "next" are one action here: the server knows whether the question has to change.
const ACTIONS: Record<string, string> = {help: 'hint', replace: 'next'}

export const javaLearningPathApi: LearningPathApi = {
  agenda: async (courseId, group): Promise<AgendaPage> => {
    const {total, first} = (await readAgenda(courseId))[group]
    return {
      total, page: 1, page_size: 1,
      items: first ? [{id: first.id, title: first.name, detail: first.detail, level: first.level, next_review: first.next_review_date}] : [],
    }
  },
  create: (courseId, {text_model, ...body}) => open(courseId, {...body, model: text_model}),
  open: async (courseId, lessonId, {new_attempt, text_model} = {}) => {
    const {kind, entry_id} = await api.get<JavaLesson>(`${path(courseId)}/lessons/${lessonId}`)
    return open(courseId, {[`${kind}_id`]: entry_id, new_attempt, model: text_model})
  },
  reopen: (courseId, {word_id, topic_id}) => open(courseId, {word_id, topic_id}),
  action: async (courseId, lesson, action, answer = '', tokenIndexes, {requestId, model} = {}) => {
    const url = `${path(courseId)}/lessons/${lesson.id}`
    if (action === 'prepare') {
      return toLesson(await api.post<JavaLesson>(`${url}/exercises`, {attempt_id: lesson.attempt_id, model}, LESSON_GENERATION_TIMEOUT_MS))
    }
    const answering = action === 'answer'
    return toLesson(await api.post<JavaLesson>(`${url}/actions`, {
      request_id: requestId ?? crypto.randomUUID(), version: lesson.revision, action: ACTIONS[action] ?? action, model,
      answer: answering && lesson.stage === STAGES.write ? answer : undefined,
      token_order: answering && lesson.stage === STAGES.arrange ? tokenIndexes : undefined,
    }, LESSON_GENERATION_TIMEOUT_MS))
  },
  lessons: notAvailable,
  lesson: async (courseId, lessonId) => toLesson(await api.get<JavaLesson>(`${path(courseId)}/lessons/${lessonId}`)),
  speech: notAvailable,
}
