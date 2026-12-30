import { api, ApiError } from './client'
import { LESSON_GENERATION_TIMEOUT_MS } from './lessonTimeout'

export interface LessonIssue {
  kind: 'meaning' | 'grammar' | 'spelling' | 'focus'
  severity: 'note' | 'error'
  original: string
  replacement: string
  explanation: string
}
/** `quote` stands in the right sentence and shows what `name` is about. */
export interface LessonSuggestion {
  kind: 'word' | 'topic'
  name: string
  quote: string
}
export interface LessonFeedback {
  verdict: string
  explanation: string
  expected?: string
  corrected?: string
  checks?: { meaning: string; grammar: string; focus: string }
  issues?: LessonIssue[]
  suggestions?: LessonSuggestion[]
}
export interface ContextLesson {
  id: number
  word_id: number | null
  topic_id: number | null
  stage: number
  revision: number
  next_review: string | null
  review_stage: number
  content: {
    version?: number
    content_policy?: number
    kind?: string
    term: string
    meaning: string
    part_of_speech: string
    level?: string
    phonetic?: string
    phonetic_native?: string
    pronunciation_note?: string
    note?: string
    teaching?: {
      overview: string
      patterns: { form: string; explanation: string }[]
      usage_note: string
      common_mistake: string
    }
    examples?: { sentence: string; translation: string; collocation: string }[]
  }
  feedback: LessonFeedback | null
  exercise?: {
    question_id?: string
    translation: string
    hints_used: number
    hints_left: number
    /** When arranging: the words in place after the last hint, as positions in `tokens`. */
    placed: number[]
    /** When writing: the parts of the sentence in order; `text` is null while a part is closed. */
    hint: { parts: { meaning: string; text: string | null }[] } | null
    revealed: string | null
    tokens: string[]
    result?: { verdict: string; answer: string; token_indexes: number[] } | null
  } | null
  progress?: number[]
  development_stage_switch?: boolean
  mistakes?: number
  completed?: boolean
  /** `right` holds the words that stand right from the beginning on, as positions in `tokens`. */
  retry?: { hint: string; kind: LessonIssue['kind']; right: number[] } | null
  recall_correct?: number
  recall_attempts?: number
  assisted?: number
  hints_used?: number | null
  answers_revealed?: number | null
  content_upgrade_pending?: boolean
  practice_pending?: boolean
  attempt_id?: string
}
export function lessonErrorCode(cause: unknown) {
  return cause instanceof ApiError ? (cause.code ?? 'provider_unavailable') : 'provider_unavailable'
}
export type AgendaGroup = 'word_review' | 'topic_review' | 'word_learning' | 'topic_learning'
export interface AgendaPage {
  items: {
    id: number
    title: string
    detail: string | null
    level: string | null
    next_review: string | null
  }[]
  total: number
  page: number
  page_size: number
}

const path = (courseId: number) => `/api/notebooks/${courseId}`

type Feedback = NonNullable<ContextLesson['feedback']>
type Judgement = Pick<
  Feedback,
  'verdict' | 'explanation' | 'corrected' | 'checks' | 'issues' | 'suggestions'
>

interface ServerLesson {
  id: number
  kind: 'word' | 'topic'
  entry_id: number
  version: number
  attempt_id: string
  exercises_ready: boolean
  term: string
  meaning: string | null
  part_of_speech: string | null
  level: string | null
  phonetic: string | null
  phonetic_native: string | null
  pronunciation_note: string | null
  next_review_date: string | null
  stage: 'learn' | 'arrange' | 'write' | 'done'
  completed: boolean
  progress: {
    arranged: number
    written: number
    mistakes: number
    hints_used: number
    answers_revealed: number
    recall_correct: number
    recall_attempts: number
  }
  teaching: ContextLesson['content']['teaching'] | null
  examples: ContextLesson['content']['examples'] | null
  exercise: {
    id: string
    translation: string
    tokens: string[]
    hints_used: number
    hints_left: number
    placed: number[]
    hint: NonNullable<ContextLesson['exercise']>['hint']
    revealed: string | null
    retry: ContextLesson['retry']
    /** Why the last answer changed nothing. */
    uncounted: 'unclear' | 'other_language' | null
    result: { answer: string; judgement: Judgement; expected: string } | null
  } | null
}

const STAGES = { learn: 0, arrange: 1, write: 2, done: 3 } as const

function toLesson(lesson: ServerLesson): ContextLesson {
  const { progress, exercise } = lesson
  const result = exercise?.result
  return {
    id: lesson.id,
    word_id: lesson.kind === 'word' ? lesson.entry_id : null,
    topic_id: lesson.kind === 'topic' ? lesson.entry_id : null,
    stage: STAGES[lesson.stage],
    revision: lesson.version,
    attempt_id: lesson.attempt_id,
    next_review: lesson.next_review_date,
    // The page only asks whether the entry is already being reviewed.
    review_stage: lesson.next_review_date ? 1 : 0,
    content: {
      kind: lesson.kind,
      term: lesson.term,
      meaning: lesson.meaning ?? '',
      part_of_speech: lesson.part_of_speech ?? '',
      level: lesson.level ?? undefined,
      phonetic: lesson.phonetic ?? undefined,
      phonetic_native: lesson.phonetic_native ?? undefined,
      pronunciation_note: lesson.pronunciation_note ?? undefined,
      teaching: lesson.teaching ?? undefined,
      examples: lesson.examples ?? undefined,
    },
    feedback: result
      ? { ...result.judgement, expected: result.expected }
      : exercise?.uncounted
        ? {
            verdict: exercise.uncounted === 'unclear' ? 'uncertain' : exercise.uncounted,
            explanation: '',
          }
        : null,
    exercise: exercise && {
      question_id: exercise.id,
      translation: exercise.translation,
      tokens: exercise.tokens,
      revealed: exercise.revealed,
      hints_used: exercise.hints_used,
      hints_left: exercise.hints_left,
      placed: exercise.placed,
      hint: exercise.hint,
      result: result
        ? { verdict: result.judgement.verdict, answer: result.answer, token_indexes: [] }
        : null,
    },
    retry: exercise?.retry ?? null,
    progress: [progress.arranged, progress.written],
    completed: lesson.completed,
    practice_pending: !lesson.exercises_ready,
    mistakes: progress.mistakes,
    recall_correct: progress.recall_correct,
    recall_attempts: progress.recall_attempts,
    hints_used: progress.hints_used,
    answers_revealed: progress.answers_revealed,
  }
}

async function open(
  courseId: number,
  body: {
    word_id?: number | null
    topic_id?: number | null
    new_attempt?: boolean
    model?: string
  },
) {
  return toLesson(
    await api.post<ServerLesson>(`${path(courseId)}/lessons`, body, LESSON_GENERATION_TIMEOUT_MS),
  )
}

interface ServerAgendaItem {
  id: number
  name: string
  detail: string | null
  level: string | null
  next_review_date: string | null
}
type ServerAgenda = Record<AgendaGroup, { total: number; first: ServerAgendaItem | null }>

// One answer holds all four groups of the "today" page, so requests made together share it.
const agendas = new Map<number, Promise<ServerAgenda>>()

function readAgenda(courseId: number): Promise<ServerAgenda> {
  const running = agendas.get(courseId)
  if (running) return running
  const agenda = api
    .get<ServerAgenda>(`${path(courseId)}/agenda`)
    .finally(() => agendas.delete(courseId))
  agendas.set(courseId, agenda)
  return agenda
}

// "replace" and "next" are one action here: the server knows whether the question has to change.
const ACTIONS: Record<string, string> = { help: 'hint', replace: 'next' }

export const learningPathApi = {
  agenda: async (courseId: number, group: AgendaGroup): Promise<AgendaPage> => {
    const { total, first } = (await readAgenda(courseId))[group]
    return {
      total,
      page: 1,
      page_size: 1,
      items: first
        ? [
            {
              id: first.id,
              title: first.name,
              detail: first.detail,
              level: first.level,
              next_review: first.next_review_date,
            },
          ]
        : [],
    }
  },
  create: (
    courseId: number,
    {
      text_model,
      ...body
    }: { word_id?: number; topic_id?: number; new_attempt?: boolean; text_model?: string },
  ) => open(courseId, { ...body, model: text_model }),
  open: async (
    courseId: number,
    lessonId: number,
    { new_attempt, text_model }: { new_attempt?: boolean; text_model?: string } = {},
  ) => {
    const { kind, entry_id } = await api.get<ServerLesson>(`${path(courseId)}/lessons/${lessonId}`)
    return open(courseId, { [`${kind}_id`]: entry_id, new_attempt, model: text_model })
  },
  /** The current state of a lesson that changed elsewhere; the attempt goes on. */
  reopen: (courseId: number, { word_id, topic_id }: ContextLesson) =>
    open(courseId, { word_id, topic_id }),
  action: async (
    courseId: number,
    lesson: ContextLesson,
    action: string,
    answer = '',
    tokenIndexes?: number[],
    { requestId, model, part }: { requestId?: string; model?: string; part?: number } = {},
  ) => {
    const url = `${path(courseId)}/lessons/${lesson.id}`
    if (action === 'prepare') {
      return toLesson(
        await api.post<ServerLesson>(
          `${url}/exercises`,
          { attempt_id: lesson.attempt_id, model },
          LESSON_GENERATION_TIMEOUT_MS,
        ),
      )
    }
    const answering = action === 'answer'
    return toLesson(
      await api.post<ServerLesson>(
        `${url}/actions`,
        {
          request_id: requestId ?? crypto.randomUUID(),
          version: lesson.revision,
          action: ACTIONS[action] ?? action,
          model,
          answer: answering && lesson.stage === STAGES.write ? answer : undefined,
          // A hint goes on from the words already placed.
          token_order:
            (answering || action === 'help') && lesson.stage === STAGES.arrange
              ? tokenIndexes
              : undefined,
          part,
        },
        LESSON_GENERATION_TIMEOUT_MS,
      ),
    )
  },
}
