import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { practicePath, type PracticeSession } from '../api/practice'
import { soundApi, type SoundTake } from '../api/sound'
import { SoundRecorder, type CaptureState } from '../lib/soundRecorder'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useConfirm } from '../hooks/useConfirm'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { TransientNotice } from './TransientNotice'
import { StudyBackControl } from './StudyBackControl'
import { ReadingSelect } from './ReadingSelect'
import { ChatLexicon } from './ChatLexicon'
import { Modal } from './Modal'
import '../sound.css'
import { AudioPlayer } from './AudioPlayer'
import { ClipPlayer } from './ClipPlayer'
import { NavigationIcon } from './NavigationIcon'
import { PlayerIcon } from './PlaybackControls'

type Pending = { blob: Blob; uid: string; segment: string; referenceId: string; url: string }
export function SoundWorkspace({
  initial,
  courseId,
}: {
  initial: PracticeSession
  courseId: number
}) {
  const { t } = useTranslation(),
    qc = useQueryClient(),
    confirm = useConfirm(),
    course = useCurrentCourse()
  const mode = initial.mode as 'shadowing' | 'pronunciation'
  const practice = usePracticeSession(initial, courseId, { errorTexts: 'sound.errors' })
  const { session, mounted, active, stage, busy, running, error, setError, fail, run } = practice
  const [scope, setScope] = useState('all'),
    scopeRef = useRef(scope),
    [audio, setAudio] = useState(''),
    [speed, setSpeed] = useState(1)
  const [repeat, setRepeat] = useState(false),
    [gap, setGap] = useState(2),
    [hide, setHide] = useState(false),
    [cycles, setCycles] = useState(0)
  const [expired, setExpired] = useState(false)
  const [capture, setCapture] = useState<CaptureState>({ phase: 'idle', seconds: 0 }),
    [pending, setPending] = useState<Pending | null>(null)
  const [finishOpen, setFinishOpen] = useState(false),
    [archive, setArchive] = useState(false),
    [finishLocked, setFinishLocked] = useState(false)
  const root = useRef<HTMLDivElement>(null),
    textRoot = useRef<HTMLDivElement>(null),
    reference = useRef<HTMLAudioElement>(null)
  const recorder = useRef<SoundRecorder | null>(null),
    urls = useRef(new Map<string, string>()),
    pendingUrl = useRef('')
  const loopTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    looping = useRef(false)
  const reviewFocus = useRef<number | null>(null)
  const started = useRef<{ segment: string; referenceId: string }>({
    segment: 'all',
    referenceId: '',
  })
  const takes = useQuery({
    queryKey: ['recordings', courseId, String(initial.id)],
    queryFn: () => soundApi.takes(courseId, initial.id),
    enabled: mode === 'pronunciation',
  })
  const sound = session.state.sound,
    passage = session.state.material?.passage || session.state.input_material || ''
  const segment = sound?.segments.find((s) => s.id === scope)
  const capturing = capture.phase !== 'idle',
    locked = busy || capturing || expired || finishLocked
  const ready = session.state.sound_ready?.includes(scope) || (scope === 'all' && session.has_audio)
  const label =
    scope === 'all'
      ? t('sound.whole')
      : t('sound.sentence', { n: (sound?.segments.findIndex((s) => s.id === scope) ?? 0) + 1 })
  const takePath = `${practicePath(courseId)}/${initial.id}/recordings`
  const referenceTitle = session.state.material?.title
  const partIndex = sound?.segments.findIndex((s) => s.id === scope) ?? -1
  function stopPlayback() {
    if (loopTimer.current) clearTimeout(loopTimer.current)
    loopTimer.current = null
    looping.current = false
    root.current?.querySelectorAll('audio').forEach((a) => a.pause())
  }
  useEffect(() => {
    const surface = root.current
    const capture = new SoundRecorder({
      state: (s) => {
        if (mounted.current) setCapture(s)
      },
      error: fail,
      complete: (blob) => {
        if (!mounted.current) return
        const url = URL.createObjectURL(blob)
        pendingUrl.current = url
        setPending({ blob, url, uid: crypto.randomUUID(), ...started.current })
      },
    })
    recorder.current = capture
    const expire = () => {
      capture.cancel()
      stopPlayback()
      if (mounted.current) {
        setExpired(true)
        setError(t('reliability.expired'))
      }
    }
    window.addEventListener('lingua:practice-expired', expire)
    const pageExit = () => {
      capture.cancel()
      stopPlayback()
    }
    window.addEventListener('pagehide', pageExit)
    const cached = urls.current
    return () => {
      window.removeEventListener('lingua:practice-expired', expire)
      window.removeEventListener('pagehide', pageExit)
      capture.cancel()
      stopPlayback()
      surface?.querySelectorAll('audio').forEach((a) => {
        a.pause()
        a.removeAttribute('src')
        a.load()
      })
      cached.forEach((url) => URL.revokeObjectURL(url))
      cached.clear()
      if (pendingUrl.current) URL.revokeObjectURL(pendingUrl.current)
    }
    // A capture belongs to this mounted session; callbacks read changing values from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (reviewFocus.current !== null) {
      const heading = root.current?.querySelector<HTMLElement>(
        `[data-review-id="${reviewFocus.current}"]`,
      )
      if (heading) {
        heading.focus()
        reviewFocus.current = null
      }
    }
  }, [takes.data])
  function exclusive(event: React.SyntheticEvent<HTMLDivElement>) {
    const playing = event.target as HTMLAudioElement
    if (locked) {
      playing.pause()
      return
    }
    if (playing !== reference.current) {
      if (loopTimer.current) clearTimeout(loopTimer.current)
      looping.current = false
    }
    root.current?.querySelectorAll('audio').forEach((a) => {
      if (a !== playing) a.pause()
    })
  }
  function select(next: string) {
    stopPlayback()
    scopeRef.current = next
    setScope(next)
    setCycles(0)
    setAudio(urls.current.get(next) || '')
    setError('')
  }
  async function prepare(nextScope = scope) {
    if (expired) return
    await run('prepare', async () => {
      stopPlayback()
      try {
        let next = await practice.refresh()
        if (!next.state.material) {
          practice.setStage('text')
          next = await practice.act('generate')
        }
        practice.setStage('audio')
        const hasSaved =
          next.state.sound_ready?.includes(nextScope) || (nextScope === 'all' && next.has_audio)
        const blob = await soundApi.audio(courseId, initial.id, nextScope, active && !hasSaved)
        if (!mounted.current) return
        const previous = urls.current.get(nextScope),
          url = URL.createObjectURL(blob)
        urls.current.set(nextScope, url)
        if (previous) URL.revokeObjectURL(previous)
        await practice.refresh()
        if (mounted.current && scopeRef.current === nextScope) setAudio(url)
      } catch (cause) {
        fail(cause)
        await practice.refresh().catch(() => {
          /* Keep material after partial preparation. */
        })
      }
    })
  }
  function clearPending() {
    if (pendingUrl.current) URL.revokeObjectURL(pendingUrl.current)
    pendingUrl.current = ''
    setPending(null)
  }
  async function save() {
    if (!pending) return
    await run('save', async () => {
      stopPlayback()
      const rows = await soundApi.save(courseId, initial.id, pending)
      if (!mounted.current) return
      qc.setQueryData(['recordings', courseId, String(initial.id)], rows)
      clearPending()
    })
  }
  async function takeAction(take: SoundTake, action: 'remove' | 'evaluate') {
    if (running.current) return
    if (
      action === 'remove' &&
      !(await confirm({
        kind: 'delete',
        title: t('sound.deleteTake'),
        message: t('sound.deleteHint'),
      }))
    )
      return
    await run(`${action}:${take.id}`, async () => {
      stopPlayback()
      if (action === 'remove') {
        await soundApi.remove(courseId, initial.id, take.id)
        if (mounted.current) await takes.refetch()
        return
      }
      const rows = await soundApi.evaluate(courseId, initial.id, take.id)
      if (!mounted.current) return
      reviewFocus.current = take.id
      qc.setQueryData(['recordings', courseId, String(initial.id)], rows)
    })
  }
  async function transfer() {
    if (running.current) return
    if (
      pending &&
      !(await confirm({
        kind: 'leave',
        confirmLabel: t('reliability.leave'),
        cancelLabel: t('reading.return'),
        title: t('sound.leavePending'),
        message: t('sound.leavePendingHint'),
      }))
    )
      return
    if (
      active &&
      mode === 'pronunciation' &&
      takes.data?.length &&
      !(await confirm({
        kind: 'leave',
        confirmLabel: t('reliability.leave'),
        cancelLabel: t('reading.return'),
        title: t('sound.leavePending'),
        message: t('sound.leaveTakesHint'),
      }))
    )
      return
    await run('transfer', async () => {
      stopPlayback()
      // The new page takes over the text and its audio.
      await practice.open({
        mode: mode === 'shadowing' ? 'pronunciation' : 'shadowing',
        parent_id: initial.id,
        level: session.state.level,
      })
    })
  }
  async function finish() {
    await run('finish', async () => {
      setFinishLocked(true)
      stopPlayback()
      await practice.finish(archive)
    })
  }
  function ended() {
    setCycles((n) => n + 1)
    if (!repeat || capturing) return
    looping.current = true
    loopTimer.current = setTimeout(() => {
      if (!looping.current || !reference.current) return
      reference.current.currentTime = 0
      void reference.current.play().catch(() => fail('playback_failed'))
    }, gap * 1000)
  }
  function record() {
    if (!audio || !sound || pending || takes.isPending || takes.isError) return
    stopPlayback()
    setError('')
    started.current = { segment: scope, referenceId: sound.id }
    void recorder.current?.start()
  }
  const scopedTakes = (takes.data || []).filter((take) => (take.segment || 'all') === scope)
  const referenceAction = (
    <button
      className={`spread-action ${audio ? 'btn-ghost' : 'btn-primary'}`}
      disabled={locked || (!active && !ready)}
      onClick={() => void prepare()}
    >
      {t(audio ? 'sound.loadAgain' : ready ? 'studio.reloadAudio' : 'studio.prepareAudio')}
    </button>
  )
  return (
    <div ref={root} className="sound-workspace" onPlayCapture={exclusive}>
      <StudyBackControl to={active ? practice.base : practice.historyUrl} />
      <header className="sound-heading">
        <div>
          <h1 className="session-title" dir="auto">
            {session.state.history_title || t(`studio.modes.${mode}`)}
          </h1>
          <p className="notebook-description">
            {t(mode === 'shadowing' ? 'sound.shadowingIntro' : 'sound.pronunciationIntro')}
          </p>
        </div>
        <span className="session-status">
          <NavigationIcon name={mode} />
          {[session.state.level, t(`sound.focus.${session.state.sound_focus || 'rhythm'}`)]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </header>
      {active && <TransientNotice active allowLeave={() => practice.leaving.current} />}
      {!active && <p className="sound-storage-note">{t('sound.archived')}</p>}
      <div className="sound-announcements" aria-live="polite">
        {error && (
          <p className="studio-error" role="alert">
            {error}
          </p>
        )}
        {busy && (
          <p role="status" className="sound-status">
            {t(`sound.stages.${stage.split(':')[0]}`, { defaultValue: t('common.loading') })}
          </p>
        )}
      </div>
      <section className="studio-paper sound-reference" aria-labelledby="sound-reference-heading">
        <div className="sound-section-heading">
          <h2 id="sound-reference-heading">
            {referenceTitle && referenceTitle !== passage.slice(0, 80)
              ? referenceTitle
              : t('sound.reference')}
          </h2>
          {passage && (
            <button
              className="btn-ghost spread-action"
              aria-pressed={hide}
              onClick={() => setHide((v) => !v)}
            >
              {t(hide ? 'sound.showText' : 'sound.hideText')}
            </button>
          )}
        </div>
        {!!sound?.segments.length && (
          <div className="sound-scopes" role="group" aria-label={t('sound.choosePart')}>
            <button
              className={scope === 'all' ? 'is-selected' : ''}
              disabled={locked || !!pending}
              aria-pressed={scope === 'all'}
              onClick={() => select('all')}
            >
              {t('sound.whole')}
            </button>
            {sound.segments.map((s, i) => (
              <button
                key={s.id}
                disabled={locked || !!pending}
                className={scope === s.id ? 'is-selected' : ''}
                aria-pressed={scope === s.id}
                onClick={() => select(s.id)}
              >
                {t('sound.sentence', { n: i + 1 })}
              </button>
            ))}
          </div>
        )}
        <div className="sound-playback">
          <div className="sound-selected-heading">
            <strong>{label}</strong>
            {cycles > 0 && <span role="status">{t('sound.cycles', { count: cycles })}</span>}
          </div>
          {!audio && referenceAction}
          {!active && !ready && <p className="sound-help">{t('sound.unsavedPart')}</p>}
          {audio && (
            <>
              <AudioPlayer
                key={audio}
                src={audio}
                audioRef={reference}
                title={t('sound.referenceAudio', { part: label })}
                speed={speed}
                position={0}
                onSpeed={setSpeed}
                disabled={locked}
                onReload={() => void prepare()}
                loading={busy}
                onEnded={ended}
                onYield={() => {
                  if (loopTimer.current) clearTimeout(loopTimer.current)
                  looping.current = false
                }}
                onPause={() => {
                  if (reference.current && !reference.current.ended && loopTimer.current) {
                    clearTimeout(loopTimer.current)
                    looping.current = false
                  }
                }}
                onError={() => fail('playback_failed')}
              />
              <div className="sound-player-options">
                <label className="sound-repeat">
                  <input
                    type="checkbox"
                    checked={repeat}
                    disabled={capturing}
                    onChange={(e) => {
                      setRepeat(e.target.checked)
                      if (!e.target.checked && loopTimer.current) {
                        clearTimeout(loopTimer.current)
                        looping.current = false
                      }
                    }}
                  />
                  {t('sound.repeatPart')}
                </label>
                <ReadingSelect
                  label={t('sound.pauseBetween')}
                  value={String(gap)}
                  onChange={(v) => setGap(Number(v))}
                  options={[0, 2, 4, 6].map((v) => ({
                    value: String(v),
                    label: t('sound.seconds', { count: v }),
                  }))}
                />
                <button className="btn-ghost" onClick={stopPlayback}>
                  {t('sound.stopPlayback')}
                </button>
                {referenceAction}
              </div>
            </>
          )}
          {!!sound?.segments.length && (
            <div className="path-actions">
              <button
                className="btn-ghost"
                disabled={locked || !!pending || partIndex < 0}
                onClick={() => select(partIndex === 0 ? 'all' : sound.segments[partIndex - 1].id)}
              >
                {t('sound.previousPart')}
              </button>
              <button
                className="btn-ghost"
                disabled={locked || !!pending || partIndex >= sound.segments.length - 1}
                onClick={() => select(sound.segments[partIndex + 1].id)}
              >
                {t('sound.nextPart')}
              </button>
            </div>
          )}
        </div>
        {passage ? (
          <div className="sound-reference-text" hidden={hide}>
            <div ref={textRoot} className="sound-passage">
              <p
                data-message-id={sound?.id}
                data-message-revision="1"
                lang={course?.target_language.code}
                dir="auto"
              >
                {segment ? (
                  <>
                    {passage.slice(0, segment.start)}
                    <mark>{passage.slice(segment.start, segment.end)}</mark>
                    {passage.slice(segment.end)}
                  </>
                ) : (
                  passage
                )}
              </p>
            </div>
            <p className="sound-help">{t('sound.lookupHint')}</p>
          </div>
        ) : (
          <p className="sound-help">{t('sound.emptyReference')}</p>
        )}
        {sound?.focus_note && <p className="sound-focus-note">{sound.focus_note}</p>}
        {mode === 'shadowing' && <p className="sound-help">{t('sound.shadowingGuide')}</p>}
      </section>
      {mode === 'pronunciation' && (
        <section
          className="studio-paper sound-recordings"
          aria-labelledby="sound-recordings-heading"
        >
          <div className="sound-section-heading">
            <h2 id="sound-recordings-heading">{t('path.yourVoice')}</h2>
            <span>{t('sound.takeCount', { count: takes.data?.length || 0 })}</span>
          </div>
          <p className="sound-help">{t('sound.recordPrivacy')}</p>
          {active && (
            <>
              <p className="sound-help">
                {audio ? t('sound.recordFor', { part: label }) : t('sound.prepareFirst')}
              </p>
              <div
                className="path-actions sound-recording-control"
                data-recording={capture.phase === 'recording'}
              >
                {capture.phase === 'recording' ? (
                  <button
                    className="btn-primary spread-action"
                    onClick={() => recorder.current?.stop()}
                  >
                    <PlayerIcon name="stop" />
                    {t('path.stop')}
                  </button>
                ) : capture.phase === 'requesting' ? (
                  <button
                    className="btn-secondary spread-action"
                    onClick={() => recorder.current?.cancel()}
                  >
                    {t('sound.cancelPermission')}
                  </button>
                ) : (
                  <button
                    className="btn-primary spread-action"
                    disabled={
                      locked ||
                      !!pending ||
                      !audio ||
                      takes.isPending ||
                      takes.isError ||
                      (takes.data?.length || 0) >= 5
                    }
                    onClick={record}
                  >
                    <NavigationIcon name="microphone" />
                    {t('path.record')}
                  </button>
                )}
                <span role="status">
                  {capture.phase !== 'idle' &&
                    t(`sound.capture.${capture.phase}`, { seconds: capture.seconds })}
                </span>
              </div>
            </>
          )}
          {pending && (
            <div className="sound-pending">
              <h3>{t('sound.preview')}</h3>
              <p>{t('sound.pendingHint')}</p>
              <ClipPlayer src={pending.url} title={t('sound.preview')} disabled={locked} />
              <div className="path-actions">
                <button className="btn-primary" disabled={locked} onClick={() => void save()}>
                  {t('sound.useTake')}
                </button>
                <button
                  className="btn-ghost"
                  disabled={locked}
                  onClick={() => {
                    stopPlayback()
                    clearPending()
                  }}
                >
                  {t('sound.recordAgain')}
                </button>
              </div>
            </div>
          )}
          {takes.isError && (
            <p role="alert">
              <button className="btn-secondary" onClick={() => void takes.refetch()}>
                {t('sound.retryTakes')}
              </button>
            </p>
          )}
          {!takes.isPending && !takes.isError && !scopedTakes.length && (
            <p className="sound-empty">{t('sound.noTakes')}</p>
          )}
          {scopedTakes.map((take) => (
            <article className="sound-take-card" key={take.client_id || take.id}>
              <div className="sound-section-heading">
                <h3>
                  {t('path.take', {
                    n:
                      (takes.data?.length || 0) -
                      (takes.data?.findIndex((r) => r.id === take.id) || 0),
                  })}
                </h3>
                <span>
                  {take.duration !== undefined &&
                    t('sound.seconds', { count: Math.round(take.duration) })}
                </span>
              </div>
              <ClipPlayer
                src={`${takePath}/${take.id}`}
                title={t('sound.yourAudio', { part: label })}
                disabled={locked}
                onError={() => fail('playback_failed')}
              />
              <div className="path-actions">
                <button
                  className="btn-secondary"
                  disabled={locked || !audio}
                  onClick={() => {
                    stopPlayback()
                    if (reference.current) {
                      reference.current.currentTime = 0
                      void reference.current.play().catch(() => fail('playback_failed'))
                    }
                  }}
                >
                  {t('sound.compareReference')}
                </button>
                {active && (
                  <>
                    {!take.analysis && (
                      <button
                        className="btn-secondary"
                        disabled={locked || !!pending}
                        onClick={() => void takeAction(take, 'evaluate')}
                      >
                        {t('sound.reviewTake')}
                      </button>
                    )}
                    <button
                      className="btn-ghost"
                      disabled={locked}
                      onClick={() => void takeAction(take, 'remove')}
                    >
                      {t('common.delete')}
                    </button>
                  </>
                )}
              </div>
              {take.silent && <p className="sound-help">{t('sound.errors.recording_silent')}</p>}
              {take.analysis && (
                <div className="sound-feedback">
                  <p className="sound-help">{t('sound.feedbackScope')}</p>
                  <h4 tabIndex={-1} data-review-id={take.id}>
                    {t(`sound.reviewStatus.${take.analysis.status}`)}
                  </h4>
                  <p>{take.analysis.summary}</p>
                  {take.analysis.observations.map((o, i) => (
                    <div className="sound-observation" key={i}>
                      <blockquote lang={course?.target_language.code}>{o.quote}</blockquote>
                      <p>{o.explanation}</p>
                      <p>{o.practice}</p>
                    </div>
                  ))}
                  <p className="sound-next">{take.analysis.next_step}</p>
                  <details>
                    <summary>{t('sound.heard')}</summary>
                    <p lang={course?.target_language.code}>{take.analysis.transcript}</p>
                    <small>{take.analysis.model}</small>
                  </details>
                </div>
              )}
            </article>
          ))}
          {active && <p className="sound-help">{t('sound.analysisPrivacy')}</p>}
        </section>
      )}
      <div className="path-actions sound-bottom">
        <button
          className="btn-secondary"
          disabled={locked || !passage}
          onClick={() => void transfer()}
        >
          {t(mode === 'shadowing' ? 'sound.toPronunciation' : 'sound.toShadowing')}
        </button>
        {active && (
          <>
            <button
              className="btn-primary"
              disabled={locked || !!pending}
              onClick={() => {
                stopPlayback()
                setError('')
                setFinishOpen(true)
              }}
            >
              {t('studio.finish')}
            </button>
            <Link className="btn-ghost" to={practice.historyUrl}>
              {t('practiceArchive.title', { mode: t(`studio.modes.${mode}`) })}
            </Link>
          </>
        )}
      </div>
      {sound && passage && !hide && (
        <ChatLexicon
          courseId={courseId}
          sessionId={initial.id}
          container={textRoot}
          target={course?.target_language.code}
          disabled={locked || !!pending}
        />
      )}
      {finishOpen && (
        <Modal
          title={t('studio.finish')}
          onClose={() => setFinishOpen(false)}
          busy={busy || finishLocked}
        >
          <label className="reading-archive-option">
            <input
              type="checkbox"
              checked={archive}
              disabled={finishLocked || busy}
              onChange={(e) => setArchive(e.target.checked)}
            />
            <span>
              <strong>{t('reading.history.keep')}</strong>
              <small>{t('sound.archiveHint')}</small>
            </span>
          </label>
          {error && (
            <p role="alert" className="studio-error">
              {error}
            </p>
          )}
          <div className="reading-exit-actions">
            <button
              className="btn-ghost"
              disabled={busy || finishLocked}
              onClick={() => setFinishOpen(false)}
            >
              {t('reading.return')}
            </button>
            <button className="btn-primary" disabled={busy} onClick={() => void finish()}>
              {t('reading.history.finishAction')}
            </button>
          </div>
        </Modal>
      )}
      <details className="sound-models">
        <summary>{t('sound.models')}</summary>
        <p>
          {t('sound.referenceModel')}: {session.state.audio_model || '—'}
        </p>
        <p>{t('sound.localCapture')}</p>
      </details>
    </div>
  )
}
