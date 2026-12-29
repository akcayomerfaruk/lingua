import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { practiceApi, type ChatMessage, type PracticeSession } from '../api/practice'
import { type LiveConversation, type SpeechSegment, type VoiceState } from '../lib/liveConversation'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { LivePractice } from './LivePractice'
import {
  ConversationLog,
  ConversationReference,
  ConversationReview,
  ConversationTranscript,
} from './Conversation'
import { ChatLexicon } from './ChatLexicon'
import { Modal } from './Modal'
import { NavigationIcon } from './NavigationIcon'
import { PracticeBook, PracticeCarry, PracticeFoot, PracticeHead } from './PracticeBook'
import { PracticeFinishDialog } from './PracticeFinishDialog'
import '../speaking.css'
import { ErrorNotice } from './ErrorNotice'

type Outgoing = { segment: SpeechSegment; failed: boolean }

/** What the learner said and the recognition finished; only this can be reviewed. */
const isSpoken = (message: ChatMessage) =>
  message.role === 'user' && message.transcript_status !== 'partial'

export function SpeakingWorkspace({
  initial,
  courseId,
}: {
  initial: PracticeSession
  courseId: number
}) {
  const { t } = useTranslation(),
    practice = usePracticeSession(initial, courseId)
  const { session, current, mounted, active, busy, running, error, setError, fail, act, run } =
    practice
  const course = useCurrentCourse(),
    target = course?.target_language.code,
    native = course?.native_language.code
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]),
    outbox = useRef(new Map<string, Outgoing>())
  const worker = useRef<Promise<boolean> | null>(null)
  const [partial, setPartial] = useState<SpeechSegment[]>([]),
    [voice, setVoice] = useState<VoiceState>({ phase: 'idle', muted: false, level: 0, model: '' })
  const controller = useRef<LiveConversation | null>(null)
  const [nextSequence] = useState(
    () => Math.max(-1, ...initial.state.messages.map((m, i) => m.sequence ?? i)) + 1,
  )
  const [finishOpen, setFinishOpen] = useState(false)
  const [finishLocked, setFinishLocked] = useState(false)
  const [spokenBefore] = useState(initial.state.speaking_duration_ms ?? 0)
  const editField = useRef<HTMLTextAreaElement>(null)
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const focusReview = useRef(false)
  const transcript = useRef<HTMLDivElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    following = useRef(true)
  const [reviewing, setReviewing] = useState(
    initial.status !== 'active' && !!initial.state.feedback,
  )
  const resting = ['idle', 'paused', 'error'].includes(voice.phase)
  const eligible = session.state.messages.some(isSpoken)
  const analysisCurrent = !!session.state.feedback && !session.state.feedback_stale
  const atLimit =
    session.state.messages.length >= 400 ||
    session.state.messages.reduce((n, m) => n + m.text.length, 0) >= 90000
  const lookupReady = resting && !outgoing.length && !partial.length
  useEffect(() => {
    if (focusReview.current && heading.current && !busy && !finishOpen) {
      focusReview.current = false
      heading.current.focus()
    }
  }, [busy, session.state.feedback, finishOpen, reviewing])
  /** In milliseconds, with what was said before the conversation was continued. */
  function spokenFor() {
    const now = controller.current?.estimatedSpeechDurationMs ?? 0
    return Math.min(86_400_000, spokenBefore + now)
  }
  function publish() {
    if (mounted.current) setOutgoing([...outbox.current.values()])
  }
  function flush(): Promise<boolean> {
    if (worker.current) return worker.current
    const task = (async () => {
      while (outbox.current.size) {
        const item = [...outbox.current.values()].sort(
            (a, b) => a.segment.sequence - b.segment.sequence,
          )[0],
          s = item.segment
        try {
          await act('transcript', {
            request_id: `${s.id}:${s.message_revision}`,
            message_id: s.id,
            sequence: s.sequence,
            role: s.role,
            text: s.text,
            message_revision: s.message_revision,
            transcript_status: s.transcript_status,
            interrupted: s.interrupted,
            captured_at: s.created_at,
            model: s.model,
            speaking_duration_ms: spokenFor(),
          })
          if (outbox.current.get(s.id)?.segment.message_revision === s.message_revision)
            outbox.current.delete(s.id)
          publish()
        } catch (cause) {
          const latest = outbox.current.get(s.id)
          if (latest) outbox.current.set(s.id, { ...latest, failed: true })
          publish()
          fail(cause)
          return false
        }
      }
      return true
    })()
    worker.current = task
    void task.then((ok) => {
      worker.current = null
      if (ok && outbox.current.size) void flush()
    })
    return task
  }
  const receive = useCallback((segment: SpeechSegment) => {
    practice.forgetRequest('evaluate')
    const previous = outbox.current.get(segment.id)
    if (previous && previous.segment.message_revision > segment.message_revision) return
    outbox.current.set(segment.id, { segment, failed: false })
    publish()
    if (![...outbox.current.values()].some((item) => item.failed)) void flush()
    const count = current.current.state.messages.length + outbox.current.size
    if (
      count >= 400 ||
      current.current.state.messages.reduce((n, m) => n + m.text.length, 0) >= 90000
    )
      void controller.current?.stop()
    // All mutable state used by the outbox lives in refs; this callback must remain stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const token = async () => {
    if (!(await sync())) throw new Error('Pending transcript')
    return practiceApi.liveToken(courseId, initial.id)
  }
  const messages = useMemo(() => {
    const map = new Map<string, ChatMessage>()
    session.state.messages.forEach((m, i) =>
      map.set(m.id ?? `legacy-${i}`, { ...m, sequence: m.sequence ?? i }),
    )
    outgoing.forEach(({ segment, failed }) =>
      map.set(segment.id, { ...segment, local_status: failed ? 'failed' : 'pending' }),
    )
    partial.forEach((s) => map.set(s.id, { ...s, local_status: 'live' }))
    return [...map.values()].sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0))
  }, [session.state.messages, outgoing, partial])
  function showMessage(id: string) {
    const el = document.getElementById(`chat-${id}`)
    el?.scrollIntoView({ block: 'nearest' })
    el?.focus({ preventScroll: true })
  }
  async function sync() {
    do {
      if (!(await flush())) return false
    } while (outbox.current.size)
    return true
  }
  async function prepare() {
    await controller.current?.stop()
    return sync()
  }
  async function evaluate() {
    await run('evaluate', async () => {
      if (!(await prepare())) return
      await act('evaluate', { request_id: practice.requestId('evaluate') })
      practice.forgetRequest('evaluate')
      focusReview.current = true
      setReviewing(true)
      setFinishOpen(false)
    })
  }
  async function openFinish() {
    await run('prepare', async () => {
      const sent = await prepare()
      const { state } = current.current
      const reviewed = !!state.feedback && !state.feedback_stale
      // Asks only if there is something to think of before.
      if (sent && (reviewed || !state.messages.some(isSpoken))) await complete()
      else setFinishOpen(true)
    })
  }
  async function complete() {
    setFinishLocked(true)
    const spoken = spokenFor()
    await practice.finish(spoken > 0 ? { speaking_duration_ms: spoken } : {})
  }
  async function finish() {
    if (outbox.current.size) return
    await run('finish', complete)
  }
  async function revise() {
    if (!editing) return
    await run('revise', async () => {
      if (!(await prepare())) return
      await act('revise_transcript', { message_id: editing.id, text: editing.text })
      practice.forgetRequest('evaluate')
      setEditing(null)
    })
  }
  async function carry(mode: 'chat' | 'writing') {
    if (running.current) return
    await run('carry', async () => {
      if (!(await prepare())) return
      const { messages, input_material, level } = current.current.state
      const material = messages.findLast((m) => m.role === 'user')?.text || input_material
      await practice.open({
        mode,
        source: 'free',
        level: level || 'auto',
        material,
        writing_format: null,
      })
    })
  }
  const editMessage = useCallback(
    (id: string, text: string) => {
      setError('')
      setEditing({ id, text })
    },
    [setEditing, setError],
  )
  const { state } = session
  const log = (
    <ConversationLog logRef={transcript} followingRef={following} version={messages}>
      {!messages.length && (
        <div className="chat-empty">
          <span className="chat-person">
            <NavigationIcon name="microphone" />
          </span>
          <h2>{t('speaking.emptyTitle')}</h2>
          <p>{t('speaking.emptyHint')}</p>
        </div>
      )}
      <ConversationTranscript
        messages={messages}
        target={target}
        native={native}
        onEdit={
          active && resting && !outgoing.length && !partial.length && !busy
            ? editMessage
            : undefined
        }
      />
    </ConversationLog>
  )
  const analyzeButton = (
    <button
      className="btn-secondary"
      disabled={busy || (!eligible && !partial.some((s) => s.role === 'user'))}
      onClick={() => void evaluate()}
    >
      {t(busy ? 'chat.analyzing' : resting ? 'chat.analyze' : 'speaking.stopAndAnalyze')}
    </button>
  )
  const messageNotices = (
    <>
      {atLimit && <p role="status">{t('chat.limit')}</p>}
      {outgoing.length > 0 && (
        <div className="voice-pending" role="status">
          <p>{t('speaking.pending', { count: outgoing.length })}</p>
          {outgoing.some((o) => o.failed) && (
            <button
              className="btn-secondary"
              disabled={busy}
              onClick={() => {
                setError('')
                void flush()
              }}
            >
              {t('insights.retry')}
            </button>
          )}
        </div>
      )}
      {error && !finishOpen && !editing && <ErrorNotice>{error}</ErrorNotice>}
    </>
  )
  return (
    <div className="chat-workspace speaking-workspace">
      <StudyBackControl to={practice.backUrl} />
      <TransientNotice
        draft
        active={active && (partial.length > 0 || outgoing.some((item) => item.failed))}
        allowLeave={() => practice.leaving.current}
      />
      <PracticeBook
        label={t(reviewing ? 'speaking.reviewTitle' : 'studio.modes.speaking')}
        className="chat-panel voice-panel"
        head={
          <PracticeHead
            mode="speaking"
            title={state.history_title || state.topic || t('studio.modes.speaking')}
            level={state.level}
            active={active}
            words={state.words}
          />
        }
        side={
          <>
            {active && (
              <LivePractice
                nextSequence={nextSequence}
                token={token}
                onSegment={receive}
                onPartial={setPartial}
                onState={setVoice}
                controllerRef={controller}
                disabled={busy || !!outgoing.length || atLimit}
              />
            )}
            <ConversationReference
              title={t('chat.reference')}
              text={state.input_material}
              target={target}
            />
            {active && (
              <details className="chat-reference">
                <summary>{t('speaking.privacy')}</summary>
                <p>{t('speaking.privacyDetail')}</p>
              </details>
            )}
          </>
        }
        sideActions={
          <>
            {active && (
              <button className="btn-secondary" disabled={busy} onClick={() => void openFinish()}>
                {t('speaking.finish')}
              </button>
            )}
            {state.feedback && (
              <button className="btn-secondary" onClick={() => setReviewing(true)}>
                {t('studio.openReview')}
              </button>
            )}
            {!analysisCurrent && analyzeButton}
          </>
        }
        work={
          <>
            {log}
            {messageNotices}
            <p className="book-kicker">
              {t(lookupReady ? 'chat.selectHint' : 'speaking.selectionHint')}
            </p>
          </>
        }
        reviewing={reviewing && !!state.feedback}
        text={log}
        review={
          <>
            <ConversationReview
              mode="speaking"
              session={session}
              target={target}
              native={native}
              heading={heading}
              onMessage={showMessage}
            />
            {messageNotices}
            <div className="book-actions">
              <button className="btn-secondary" onClick={() => setReviewing(false)}>
                {t('studio.backTo.speaking')}
              </button>
              {analyzeButton}
              {active && (
                <button className="btn-primary" disabled={busy} onClick={() => void openFinish()}>
                  {t('speaking.finish')}
                </button>
              )}
            </div>
          </>
        }
      />
      <PracticeFoot
        action={
          messages.length > 0 && (
            <PracticeCarry
              modes={['chat', 'writing']}
              hint={t('chat.carryHint')}
              disabled={busy}
              onCarry={(mode) => void carry(mode)}
            />
          )
        }
      >
        <details>
          <summary>{t('speaking.modelDetails')}</summary>
          <p>
            {t('studio.modes.speaking')}: {voice.model || state.live_model || '—'}
          </p>
          <p>
            {t('speaking.reviewTitle')}: {state.active_model || '—'}
          </p>
          <Link to="/settings">{t('studio.settings')}</Link>
        </details>
      </PracticeFoot>
      {editing && (
        <Modal
          title={t('speaking.edit')}
          onClose={() => setEditing(null)}
          busy={busy}
          maxWidth="max-w-lg"
          footer={
            <>
              <button className="btn-ghost" disabled={busy} onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn-primary"
                disabled={busy || !editing.text.trim()}
                onClick={() => void revise()}
              >
                {t('common.save')}
              </button>
            </>
          }
        >
          <div className="dialog-stack">
            <p>{t('speaking.editHint')}</p>
            <div className="voice-words" role="group" aria-label={t('speaking.tapWord')}>
              {Array.from(editing.text.matchAll(/\S+/gu), (word) => (
                <button
                  key={word.index}
                  type="button"
                  lang={target}
                  onClick={() => {
                    // Selected rather than removed: typing replaces it, and nothing is lost before.
                    editField.current?.focus()
                    editField.current?.setSelectionRange(word.index, word.index + word[0].length)
                  }}
                >
                  {word[0]}
                </button>
              ))}
            </div>
            <p className="reading-muted">{t('speaking.tapWord')}</p>
            <label>
              <span className="field-label">{t('speaking.editLabel')}</span>
              <textarea
                ref={editField}
                className="input"
                rows={4}
                maxLength={20000}
                value={editing.text}
                lang={target}
                dir="auto"
                onChange={(e) => setEditing({ ...editing, text: e.target.value })}
              />
            </label>
            {error && <ErrorNotice>{error}</ErrorNotice>}
          </div>
        </Modal>
      )}
      {finishOpen && (
        <PracticeFinishDialog
          title={t('speaking.finish')}
          busy={busy}
          locked={finishLocked}
          blocked={outgoing.length > 0}
          error={error}
          finishLabel={analysisCurrent ? undefined : t('chat.skipReview')}
          onReview={eligible && !analysisCurrent ? () => void evaluate() : undefined}
          onClose={() => setFinishOpen(false)}
          onFinish={() => void finish()}
        >
          <p>{t(analysisCurrent ? 'chat.reviewReady' : 'chat.finishHint')}</p>
          {outgoing.length > 0 && (
            <button className="btn-secondary" disabled={busy} onClick={() => void flush()}>
              {t('speaking.retryPending')}
            </button>
          )}
        </PracticeFinishDialog>
      )}
      <ChatLexicon
        courseId={courseId}
        sessionId={session.id}
        target={target}
        container={transcript}
        disabled={!lookupReady}
      />
    </div>
  )
}
