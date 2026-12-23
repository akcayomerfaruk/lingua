import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { StudyBackControl } from '../components/StudyBackControl'
import { StudyPageHeading } from '../components/StudyPageHeading'
import { TransientNotice } from '../components/TransientNotice'
import { useTransientPractice } from '../hooks/useTransientPractice'
import { TextSourceTabs } from '../components/StudyTabs'
import { ReadingSelect } from '../components/ReadingSelect'
import { PracticeHistoryPage } from '../components/PracticeHistoryPage'
import { NavigationIcon } from '../components/NavigationIcon'
import { SoundWorkspace } from '../components/SoundWorkspace'
import { ApiError } from '../api/client'
import { practiceApi, discardUnopenedPractice, hasLivePractice } from '../api/practice'
import { useLanguageId } from '../hooks/useCurrentCourse'
import '../reading.css'

export function SoundPracticePage({ mode }: { mode: 'shadowing' | 'pronunciation' }) {
  const { sessionId } = useParams(),
    id = useLanguageId()
  if (sessionId === 'history')
    return <PracticeHistoryPage key={`${id}:${mode}`} courseId={id} mode={mode} />
  return <SoundSession key={`${id}:${mode}:${sessionId || 'new'}`} mode={mode} />
}
function SoundSession({ mode }: { mode: 'shadowing' | 'pronunciation' }) {
  const { t } = useTranslation(),
    id = useLanguageId(),
    { courseSlug, sessionId } = useParams(),
    [params] = useSearchParams(),
    navigate = useNavigate()
  const base = `/languages/${courseSlug}/study`,
    history = `${base}/${mode}/history`,
    archived = !!sessionId && Number(sessionId) > 0
  const [text, setText] = useState(params.get('text') || ''),
    [entry, setEntry] = useState<'generate' | 'own'>(params.get('text') ? 'own' : 'generate')
  const [level, setLevel] = useState('auto'),
    [focus, setFocus] = useState(mode === 'shadowing' ? 'rhythm' : 'sounds'),
    [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    mounted = useRef(true),
    leaving = useRef(false)
  useTransientPractice(id, sessionId ? Number(sessionId) : undefined)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const session = useQuery({
    queryKey: ['practice', id, sessionId],
    queryFn: () => practiceApi.get(id, Number(sessionId)),
    enabled: id > 0 && !!sessionId && (archived || hasLivePractice(id, Number(sessionId))),
  })
  async function start() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await practiceApi.create(id, {
        mode,
        level,
        source: 'free',
        material: entry === 'own' ? text : '',
        sound_focus: focus,
        sound_target: entry === 'generate' ? target : '',
      })
      if (!mounted.current) {
        discardUnopenedPractice(id, result.id)
        return
      }
      leaving.current = true
      navigate(`${base}/${mode}/${result.id}`)
    } catch (cause) {
      if (mounted.current)
        setError(
          t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {
            defaultValue: t('studio.error'),
          }),
        )
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  if (sessionId && !archived && !hasLivePractice(id, Number(sessionId)))
    return <Navigate to={`${base}/${mode}`} replace />
  if (sessionId) {
    if (session.isError)
      return (
        <div className="learning-path">
          <StudyBackControl to={archived ? history : base} />
          <p role="alert">{t('studio.error')}</p>
          <button className="btn-secondary" onClick={() => void session.refetch()}>
            {t('insights.retry')}
          </button>
        </div>
      )
    if (!session.data) return <p role="status">{t('common.loading')}</p>
    if (session.data.mode !== mode || (archived && !session.data.state.saved_to_history))
      return <Navigate to={history} replace />
    return (
      <div className="learning-path studio-sound">
        <SoundWorkspace initial={session.data} courseId={id} />
      </div>
    )
  }
  const historyTitle = t('practiceArchive.title', { mode: t(`studio.modes.${mode}`) })
  return (
    <div
      className="learning-path studio-sound studio-sound-setup study-preparation"
      data-study-mode={mode}
    >
      <StudyBackControl to={base} />
      <TransientNotice draft active={!!text.trim()} allowLeave={() => leaving.current} />
      <div className="study-tabbed">
        <StudyPageHeading
          title={t(`studio.modes.${mode}`)}
          description={t(
            mode === 'shadowing' ? 'sound.shadowingIntro' : 'sound.pronunciationIntro',
          )}
          icon={mode}
          tabs={
            <TextSourceTabs
              value={entry}
              onChange={setEntry}
              disabled={busy}
              controls="sound-setup"
            />
          }
        >
          <Link className="btn-secondary spread-action" to={history}>
            <NavigationIcon name="journal" />
            {historyTitle}
          </Link>
        </StudyPageHeading>
        <section className="studio-paper" id="sound-setup">
          <fieldset className="studio-setup-fields" disabled={busy}>
            {entry === 'own' ? (
              <label className="reading-own-paper">
                <span className="reading-own-heading">{t('path.soundText')}</span>
                <textarea
                  className="reading-own-text"
                  rows={5}
                  maxLength={3000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t('sound.ownPlaceholder')}
                />
                <small>{text.length}/3000</small>
              </label>
            ) : (
              <div className="studio-menu-grid">
                <ReadingSelect
                  label={t('studio.level')}
                  value={level}
                  onChange={setLevel}
                  options={['auto', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((value) => ({
                    value,
                    label: value === 'auto' ? t('sound.defaultLevel') : value,
                  }))}
                />
                <label className="sound-target">
                  <span>{t('sound.target')}</span>
                  <input
                    value={target}
                    maxLength={120}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder={t('sound.targetPlaceholder')}
                    autoComplete="off"
                  />
                </label>
              </div>
            )}
            <ReadingSelect
              label={t('sound.focusLabel')}
              value={focus}
              onChange={setFocus}
              options={['sounds', 'stress', 'rhythm'].map((value) => ({
                value,
                label: t(`sound.focus.${value}`),
              }))}
            />
            {error && (
              <p role="alert" className="studio-error">
                {error}
              </p>
            )}
            <footer className="study-setup-actions">
              <p className="studio-note">{t(`sound.focusHint.${focus}`)}</p>
              <button
                className="btn-primary spread-action"
                disabled={busy || (entry === 'own' && !text.trim())}
                onClick={() => void start()}
              >
                {t(busy ? 'common.loading' : `studio.start.${mode}`)}
              </button>
            </footer>
          </fieldset>
        </section>
      </div>
    </div>
  )
}
