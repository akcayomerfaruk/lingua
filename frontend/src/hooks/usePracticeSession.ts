import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  discardUnopenedPractice,
  practiceApi,
  type PracticeMode,
  type PracticeSession,
} from '../api/practice'
import { useConfirm } from './useConfirm'

/**
 * What writing, chat, speaking and sound practice have in common: the session as the server last
 * confirmed it, one step at a time, readable errors, finishing and moving on to another practice.
 *
 * @param initialError code of an error that happened while the session was prepared
 * @param errorTexts translations looked up before the general ones
 */
export function usePracticeSession(
  initial: PracticeSession,
  courseId: number,
  { initialError, errorTexts }: { initialError?: string; errorTexts?: string } = {},
) {
  const { t } = useTranslation()
  const { courseSlug } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const base = `/languages/${courseSlug}/study`
  const historyUrl = `${base}/${initial.mode}/history${location.search}`

  // Decided on arrival: a new practice is in the history as soon as something is written in it.
  const [backUrl] = useState(initial.state.saved_to_history ? historyUrl : base)
  const [session, setSession] = useState(initial)
  // Requests that are already running read the newest revision from here.
  const current = useRef(initial)
  const mounted = useRef(true)
  /** Set once leaving is intended, so the page does not warn about it. */
  const leaving = useRef(false)
  const [stage, setStage] = useState('')
  const running = useRef(false)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const requestIds = useRef(new Map<string, string>())
  const [error, setError] = useState(() => (initialError ? errorText(initialError) : ''))
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  function errorText(cause: unknown) {
    const code =
      typeof cause === 'string'
        ? cause
        : (cause instanceof ApiError && cause.code) || 'provider_unavailable'
    if (code === 'chat_limit') return t('chat.limit')
    return t([
      ...(errorTexts ? [`${errorTexts}.${code}`] : []),
      `studio.errors.${code}`,
      'studio.error',
    ])
  }
  function fail(cause: unknown) {
    if (mounted.current) setError(errorText(cause))
  }

  function update(next: PracticeSession) {
    current.current = next
    // Also after leaving: the last words may still have been on their way.
    queryClient.setQueryData(['practice', courseId, String(initial.id)], next)
    void queryClient.invalidateQueries({ queryKey: ['practice-history', courseId] })
    if (mounted.current) setSession(next)
  }
  async function refresh() {
    const next = await practiceApi.get(courseId, initial.id)
    update(next)
    return next
  }

  /** Sends a step after the ones before it. After a conflict the page shows what the server has. */
  function act(name: string, extra: object = {}): Promise<PracticeSession> {
    const step = queue.current.then(async () => {
      try {
        const next = await practiceApi.action(courseId, current.current, name, extra)
        // The receipt of a finished session has no content; the page keeps showing the last one.
        if (name !== 'finish' && name !== 'archive_finish') update(next)
        return next
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409)
          await refresh().catch(() => {
            /* Keep what is visible. */
          })
        throw cause
      }
    })
    queue.current = step.catch(() => {})
    return step
  }

  /** Runs one visible task; another one cannot start before it ends. */
  async function run(name: string, task: () => Promise<void>) {
    if (running.current) return
    running.current = true
    setStage(name)
    setError('')
    try {
      await task()
    } catch (cause) {
      fail(cause)
    } finally {
      running.current = false
      if (mounted.current) setStage('')
    }
  }

  /** The same id until the step succeeds, so that a retry after a lost answer is not a second step. */
  function requestId(name: string) {
    const id = requestIds.current.get(name) ?? crypto.randomUUID()
    requestIds.current.set(name, id)
    return id
  }
  /** Call when the step succeeded or its content changed. */
  function forgetRequest(name: string) {
    requestIds.current.delete(name)
  }

  /**
   * Ends the session. Call it inside {@link run}.
   * @param keepSound for the sound practices, which are kept only if asked to; the others stay in
   * the history if anything was written or said
   */
  async function finish(extra: object = {}, keepSound = false) {
    const name = keepSound ? 'archive_finish' : 'finish'
    const receipt = await act(name, { ...extra, request_id: requestId(name) })
    if (keepSound && !receipt.archive_id) throw new Error('Missing archive acknowledgement')
    current.current = { ...current.current, status: 'completed' }
    leaving.current = true
    void queryClient.invalidateQueries({ queryKey: ['practice-history', courseId] })
    void queryClient.invalidateQueries({ queryKey: ['languages'] })
    if (mounted.current) navigate(receipt.archive_id ? historyUrl : base, { replace: true })
  }

  /** Asks before a sound practice is left, which deletes it. */
  async function confirmLeave() {
    return (
      session.status !== 'active' ||
      confirm({
        kind: 'leave',
        confirmLabel: t('reliability.leave'),
        cancelLabel: t('reading.return'),
        title: t('reliability.leaveTitle'),
        message: t('reliability.leaveHint'),
      })
    )
  }
  /** Replaces this page with a new practice. Call it inside {@link run}, and after {@link confirmLeave} where leaving deletes it. */
  async function open(input: { mode: PracticeMode; [field: string]: unknown }) {
    const next = await practiceApi.create(courseId, input)
    if (!mounted.current) {
      discardUnopenedPractice(courseId, next.id)
      return
    }
    leaving.current = true
    navigate(`${base}/${input.mode}/${next.id}`)
  }

  return {
    session,
    current,
    mounted,
    leaving,
    base,
    historyUrl,
    backUrl,
    active: session.status === 'active',
    stage,
    setStage,
    busy: stage !== '',
    running,
    error,
    setError,
    fail,
    update,
    refresh,
    act,
    run,
    requestId,
    forgetRequest,
    finish,
    confirmLeave,
    open,
  }
}
