import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { practicePath, type PracticeSession } from '../api/practice'
import { soundApi, type SoundTake } from '../api/sound'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useConfirm } from '../hooks/useConfirm'
import { useSamplePlayback } from '../hooks/useSamplePlayback'
import { useStableCallback } from '../hooks/useStableCallback'
import { useTakeRecorder } from '../hooks/useTakeRecorder'
import { usePracticeSession } from '../hooks/usePracticeSession'
import { TransientNotice } from './TransientNotice'
import { StudyBackControl } from './StudyBackControl'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import { ReadingSelect } from './ReadingSelect'
import { SmoothHeight } from './SmoothHeight'
import { ChatLexicon } from './ChatLexicon'
import { PracticeFinishDialog } from './PracticeFinishDialog'
import '../sound.css'
import { AudioPlayer } from './AudioPlayer'
import { ClipPlayer } from './ClipPlayer'
import { NavigationIcon } from './NavigationIcon'
import { PlayerIcon } from './PlaybackControls'
import { PracticeBook, PracticeFoot, PracticeHead } from './PracticeBook'
import { TakeCard, TakeList } from './SoundTakes'
import { ErrorNotice } from './ErrorNotice'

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
  const [scope, setScope] = useState('all')
  // A text that is still being prepared must not replace the one chosen meanwhile.
  const scopeRef = useRef(scope)
  const [audio, setAudio] = useState('')
  const [speed, setSpeed] = useState(1)
  const [hide, setHide] = useState(false)
  const [expired, setExpired] = useState(false)
  const [finishOpen, setFinishOpen] = useState(false)
  const [archive, setArchive] = useState(false)
  const [finishLocked, setFinishLocked] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const textRoot = useRef<HTMLDivElement>(null)
  const urls = useRef(new Map<string, string>())
  const reviewFocus = useRef<number | null>(null)
  const recorder = useTakeRecorder(fail)
  const { capture, pending } = recorder
  const [takeId, setTakeId] = useState<number | null>(null)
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
  const playback = useSamplePlayback(root, {
    locked,
    capturing,
    onError: () => fail('playback_failed'),
  })
  const ready = session.state.sound_ready?.includes(scope) || (scope === 'all' && session.has_audio)
  const label =
    scope === 'all'
      ? t('sound.whole')
      : t('sound.sentence', { n: (sound?.segments.findIndex((s) => s.id === scope) ?? 0) + 1 })
  const takePath = `${practicePath(courseId)}/${initial.id}/recordings`
  const referenceTitle = session.state.material?.title
  const scopesRow = useSlidingIndicator<HTMLDivElement>(`${scope}:${sound?.segments.length ?? 0}`)
  const partIndex = sound?.segments.findIndex((s) => s.id === scope) ?? -1
  const expire = useStableCallback(() => {
    recorder.cancel()
    playback.stop()
    setExpired(true)
    setError(t('reliability.expired'))
  })
  useEffect(() => {
    window.addEventListener('vocafolio:practice-expired', expire)
    return () => window.removeEventListener('vocafolio:practice-expired', expire)
  }, [expire])
  useEffect(() => {
    const cached = urls.current
    return () => {
      cached.forEach((url) => URL.revokeObjectURL(url))
      cached.clear()
    }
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
  function select(next: string) {
    playback.stop()
    scopeRef.current = next
    setScope(next)
    playback.resetCycles()
    setAudio(urls.current.get(next) || '')
    setError('')
  }
  async function prepare(nextScope = scope) {
    if (expired) return
    await run('prepare', async () => {
      playback.stop()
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
  async function save() {
    if (!pending) return
    await run('save', async () => {
      playback.stop()
      const rows = await soundApi.save(courseId, initial.id, pending)
      if (!mounted.current) return
      qc.setQueryData(['recordings', courseId, String(initial.id)], rows)
      recorder.clearPending()
      setTakeId(null)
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
      playback.stop()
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
      playback.stop()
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
      playback.stop()
      await practice.finish({}, archive)
    })
  }
  function record() {
    if (!audio || !sound || pending || takes.isPending || takes.isError) return
    playback.stop()
    setError('')
    recorder.start(scope, sound.id)
  }
  const scopedTakes = (takes.data || []).filter((take) => (take.segment || 'all') === scope)
  const take = scopedTakes.find((row) => row.id === takeId) ?? scopedTakes[0]
  const target = course?.target_language.code
  const segments = sound?.segments ?? []
  const prepareButton = (
    <button
      className="btn-primary"
      disabled={locked || (!active && !ready)}
      onClick={() => void prepare()}
    >
      {t(ready ? 'studio.reloadAudio' : 'studio.prepareAudio')}
    </button>
  )
  const recordButton =
    capture.phase === 'recording' ? (
      <button className="btn-primary" onClick={() => recorder.stop()}>
        <PlayerIcon name="stop" />
        {t('path.stop')}
      </button>
    ) : capture.phase === 'requesting' ? (
      <button className="btn-secondary book-main" onClick={() => recorder.cancel()}>
        {t('sound.cancelPermission')}
      </button>
    ) : (
      <button
        className="btn-primary"
        disabled={
          locked || !!pending || takes.isPending || takes.isError || (takes.data?.length || 0) >= 5
        }
        onClick={record}
      >
        <NavigationIcon name="microphone" />
        {t('path.record')}
      </button>
    )
  return (
    <div ref={root} className="sound-workspace" onPlayCapture={playback.onPlay}>
      <StudyBackControl to={active ? practice.base : practice.historyUrl} />
      {active && <TransientNotice active allowLeave={() => practice.leaving.current} />}
      {!active && <p className="sound-help">{t('sound.archived')}</p>}
      <div className="sound-announcements" aria-live="polite">
        {error && !finishOpen && <ErrorNotice>{error}</ErrorNotice>}
        {busy && (
          <p role="status" className="sound-status">
            {t(`sound.stages.${stage.split(':')[0]}`, { defaultValue: t('common.loading') })}
          </p>
        )}
      </div>
      <PracticeBook
        label={t(`studio.modes.${mode}`)}
        head={
          <PracticeHead
            mode={mode}
            title={
              session.state.history_title ||
              (referenceTitle && referenceTitle !== passage.slice(0, 80) ? referenceTitle : '') ||
              t(`studio.modes.${mode}`)
            }
            level={session.state.level}
            focus={t(`sound.focus.${session.state.sound_focus || 'rhythm'}`)}
            active={active}
          />
        }
        side={
          <>
            {segments.length > 0 && (
              <div
                ref={scopesRow}
                className="sound-scopes"
                role="group"
                aria-label={t('sound.choosePart')}
              >
                <span className="sound-scopes-indicator" aria-hidden="true" />
                <button
                  disabled={locked || !!pending}
                  aria-pressed={scope === 'all'}
                  onClick={() => select('all')}
                >
                  {t('sound.whole')}
                </button>
                {segments.map((s, i) => (
                  <button
                    key={s.id}
                    disabled={locked || !!pending}
                    aria-pressed={scope === s.id}
                    onClick={() => select(s.id)}
                  >
                    {t('sound.sentence', { n: i + 1 })}
                  </button>
                ))}
              </div>
            )}
            {audio && (
              <div className="sound-loop">
                <label className="sound-repeat">
                  <input
                    type="checkbox"
                    checked={playback.repeat}
                    disabled={capturing}
                    onChange={(e) => playback.setRepeat(e.target.checked)}
                  />
                  {t('sound.repeatPart')}
                </label>
                <SmoothHeight open={playback.repeat} className="sound-gap">
                  <ReadingSelect
                    label={t('sound.pauseBetween')}
                    value={String(playback.gap)}
                    onChange={(v) => playback.setGap(Number(v))}
                    options={[0, 2, 4, 6].map((v) => ({
                      value: String(v),
                      label: t('sound.seconds', { count: v }),
                    }))}
                  />
                </SmoothHeight>
              </div>
            )}
            {mode === 'pronunciation' && (
              <TakeList
                takes={takes.data}
                failed={takes.isError}
                onRetry={() => void takes.refetch()}
                shown={scopedTakes}
                current={pending ? undefined : take?.id}
                disabled={locked || !!pending}
                onChoose={(id) => {
                  playback.stop()
                  setTakeId(id)
                }}
              />
            )}
            {sound?.focus_note && <p className="sound-focus-note">{sound.focus_note}</p>}
            {mode === 'shadowing' && (
              <details>
                <summary>{t('sound.guide')}</summary>
                <p className="sound-help">{t('sound.shadowingGuide')}</p>
              </details>
            )}
          </>
        }
        sideActions={
          active && (
            <button
              className="btn-secondary"
              disabled={locked || !!pending}
              onClick={() => {
                playback.stop()
                setError('')
                setFinishOpen(true)
              }}
            >
              {t('studio.finish')}
            </button>
          )
        }
        work={
          <>
            <div className="book-heading">
              <h2>{segment ? label : t('sound.reference')}</h2>
              {passage && (
                <button
                  className="btn-ghost"
                  aria-pressed={hide}
                  onClick={() => setHide((v) => !v)}
                >
                  {t(hide ? 'sound.showText' : 'sound.hideText')}
                </button>
              )}
            </div>
            {passage ? (
              <div className="sound-reference-text" hidden={hide}>
                <div ref={textRoot} className="sound-passage" data-part={segment ? '' : undefined}>
                  <p data-message-id={sound?.id} data-message-revision="1" lang={target} dir="auto">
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
            {!active && !ready && <p className="sound-help">{t('sound.unsavedPart')}</p>}
            {audio && (
              <div className="sound-row sound-reference">
                <span className="book-kicker">{t('sound.sample')}</span>
                <AudioPlayer
                  key={audio}
                  src={audio}
                  audioRef={playback.sample}
                  title={t('sound.referenceAudio', { part: label })}
                  speed={speed}
                  position={0}
                  onSpeed={setSpeed}
                  disabled={locked}
                  onReload={() => void prepare()}
                  loading={busy}
                  onEnded={playback.onSampleEnded}
                  onYield={playback.stopRepeating}
                  onPause={playback.onSamplePause}
                  onError={() => fail('playback_failed')}
                />
              </div>
            )}
            {(playback.cycles > 0 || playback.repeat) && audio && (
              <div className="sound-cycles">
                {playback.cycles > 0 && (
                  <span role="status">{t('sound.cycles', { count: playback.cycles })}</span>
                )}
                {playback.repeat && (
                  <button className="btn-ghost" onClick={playback.stop}>
                    {t('sound.stopPlayback')}
                  </button>
                )}
              </div>
            )}
            {pending && (
              <div className="sound-pending sound-own">
                <div className="sound-row">
                  <span className="book-kicker">{t('sound.you')}</span>
                  <ClipPlayer src={pending.url} title={t('sound.preview')} disabled={locked} />
                </div>
                <p className="sound-help">{t('sound.pendingHint')}</p>
              </div>
            )}
            {!pending && take && (
              <TakeCard
                take={take}
                takes={takes.data}
                src={`${takePath}/${take.id}`}
                title={t('sound.yourAudio', { part: label })}
                language={target}
                active={active}
                disabled={locked}
                onEvaluate={() => void takeAction(take, 'evaluate')}
                onRemove={() => void takeAction(take, 'remove')}
                onError={() => fail('playback_failed')}
              />
            )}
            {mode === 'pronunciation' && active && (
              <p
                className="sound-capture"
                role="status"
                data-recording={capture.phase === 'recording'}
              >
                {capture.phase !== 'idle'
                  ? t(`sound.capture.${capture.phase}`, { seconds: capture.seconds })
                  : pending
                    ? ''
                    : audio
                      ? t('sound.recordFor', { part: label })
                      : t('sound.prepareFirst')}
              </p>
            )}
            <div className="book-actions">
              {mode === 'shadowing' && segments.length > 0 && (
                <button
                  className="btn-secondary"
                  disabled={locked || partIndex < 0}
                  onClick={() => select(partIndex === 0 ? 'all' : segments[partIndex - 1].id)}
                >
                  <NavigationIcon name="previous" />
                  {t('sound.previousPart')}
                </button>
              )}
              {mode === 'shadowing' && segments.length > 0 && (
                <button
                  className={audio ? 'btn-primary' : 'btn-secondary'}
                  disabled={locked || partIndex >= segments.length - 1}
                  onClick={() => select(segments[partIndex + 1].id)}
                >
                  {t('sound.nextPart')}
                  <NavigationIcon name="next" />
                </button>
              )}
              {pending && (
                <button
                  className="btn-secondary"
                  disabled={locked}
                  onClick={() => {
                    playback.stop()
                    recorder.clearPending()
                  }}
                >
                  {t('sound.recordAgain')}
                </button>
              )}
              {audio && (pending || take) && !capturing && (
                <button className="btn-secondary" disabled={locked} onClick={playback.playBoth}>
                  {t('sound.playBoth')}
                </button>
              )}
              {pending ? (
                <button className="btn-primary" disabled={locked} onClick={() => void save()}>
                  {t('sound.useTake')}
                </button>
              ) : !audio ? (
                prepareButton
              ) : (
                mode === 'pronunciation' && active && recordButton
              )}
            </div>
          </>
        }
      />
      <PracticeFoot
        action={
          <button
            className="btn-ghost practice-carry"
            disabled={locked || !passage}
            onClick={() => void transfer()}
          >
            {t(mode === 'shadowing' ? 'sound.toPronunciation' : 'sound.toShadowing')}
          </button>
        }
      >
        <details>
          <summary>{t('sound.models')}</summary>
          <p>
            {t('sound.referenceModel')}: {session.state.audio_model || '—'}
          </p>
          {mode === 'pronunciation' && (
            <p>
              {t('sound.localCapture')} {t('sound.recordPrivacy')}
            </p>
          )}
          {active && (
            <Link to={practice.historyUrl}>
              {t('practiceArchive.title', { mode: t(`studio.modes.${mode}`) })}
            </Link>
          )}
        </details>
      </PracticeFoot>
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
        <PracticeFinishDialog
          archive={archive}
          onArchive={setArchive}
          keepHint={t('sound.archiveHint')}
          busy={busy}
          locked={finishLocked}
          error={error}
          onClose={() => setFinishOpen(false)}
          onFinish={() => void finish()}
        />
      )}
    </div>
  )
}
