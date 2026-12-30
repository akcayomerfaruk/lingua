import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  practiceKey,
  prepareListening,
  type ListeningStage,
  type PracticeSession,
} from '../api/practice'

/**
 * Makes the text, the sound and the questions of a listening. What is already there is kept when a
 * step fails, so trying again goes on from it. If the sound came out shorter or longer than asked,
 * it waits until the user accepts that.
 */
export function useListeningPreparation(
  courseId: number,
  onReady?: (session: PracticeSession) => void,
) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [stage, setStage] = useState<ListeningStage | null>(null)
  const [error, setError] = useState('')
  const [durationCheck, setDurationCheck] =
    useState<PracticeSession['state']['listening_duration_check']>()
  const durationAccepted = useRef(false)
  const session = useRef<PracticeSession | null>(null)
  // Answers to a cancelled run are ignored.
  const run = useRef(0)
  useEffect(
    () => () => {
      run.current++
    },
    [],
  )

  /** @param create asked only once; a second try uses the same session */
  async function prepare(
    firstStage: ListeningStage,
    create: () => PracticeSession | Promise<PracticeSession>,
  ) {
    if (stage) return
    const thisRun = ++run.current
    const isCurrent = () => run.current === thisRun
    setStage(firstStage)
    setError('')
    setDurationCheck(undefined)
    try {
      const created = session.current ?? (await create())
      if (!isCurrent()) return
      session.current = created
      const ready = await prepareListening(
        courseId,
        created,
        (next) => {
          if (isCurrent()) setStage(next)
        },
        { isCurrent, acceptDuration: durationAccepted.current },
      )
      if (!isCurrent()) return
      if (ready.state.listening_questions_pending && ready.state.listening_duration_check) {
        setDurationCheck(ready.state.listening_duration_check)
        return
      }
      qc.setQueryData(practiceKey(courseId, ready.id, 'listening'), ready)
      void qc.invalidateQueries({ queryKey: ['practice-history', courseId] })
      onReady?.(ready)
    } catch (cause) {
      if (isCurrent())
        setError(
          t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {
            defaultValue: t('studio.error'),
          }),
        )
    } finally {
      if (isCurrent()) setStage(null)
    }
  }

  function cancel() {
    run.current++
    session.current = null
    durationAccepted.current = false
    setStage(null)
    setError('')
    setDurationCheck(undefined)
  }

  return {
    stage,
    error,
    durationCheck,
    prepare,
    cancel,
    acceptDuration: () => {
      durationAccepted.current = true
    },
  }
}
