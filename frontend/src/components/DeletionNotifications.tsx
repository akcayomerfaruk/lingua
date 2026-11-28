import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { languagesApi, type PendingCourseDeletion } from '../api/languages'
import { courseSlug } from '../lib/courseSlug'
import { langName } from '../lib/langName'
import { getSelectedCourseSlug, setSelectedCourseSlug } from '../lib/selectedLanguage'

export function DeletionNotifications() {
  const {t} = useTranslation()
  const qc = useQueryClient()
  const query = useQuery({queryKey: ['course-deletions'], queryFn: languagesApi.pendingDeletions,
    refetchInterval: query => query.state.data?.length ? 1000 : false})
  const [now, setNow] = useState(Date.now)
  const [busy, setBusy] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const expired = useRef(new Set<string>())
  const rows = query.data
  useEffect(() => {
    if (!rows?.length) return
    const timer = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(timer)
  }, [rows])
  useEffect(() => {
    for (const row of rows ?? []) {
      if (Date.parse(row.expires_at) <= now && !expired.current.has(row.token)) {
        expired.current.add(row.token)
        void qc.invalidateQueries({queryKey: ['languages']})
        void qc.invalidateQueries({queryKey: ['course-deletions']})
      }
    }
  }, [rows, now, qc])

  async function undo(token: string) {
    if (busy.includes(token)) return
    setBusy(value => [...value, token])
    setErrors(value => ({...value, [token]: ''}))
    try {
      const course = await languagesApi.undoDeletion(token)
      if (!getSelectedCourseSlug()) setSelectedCourseSlug(courseSlug(course))
      qc.setQueryData<PendingCourseDeletion[]>(['course-deletions'], current => (current ?? []).filter(row => row.token !== token))
      await Promise.all([qc.invalidateQueries({queryKey: ['languages']}), qc.invalidateQueries({queryKey: ['course-deletions']})])
    } catch {
      setErrors(value => ({...value, [token]: t('languages.undoFailed')}))
      void qc.invalidateQueries({queryKey: ['languages']})
      void qc.invalidateQueries({queryKey: ['course-deletions']})
    } finally {setBusy(value => value.filter(id => id !== token))}
  }

  return createPortal(<div className="notification-stack" aria-live="polite" aria-relevant="additions removals">
    {(rows ?? []).filter(row => Date.parse(row.expires_at) > now || busy.includes(row.token)).map(row => <section className="notification-card" key={row.token} aria-label={t('languages.deleted')}>
      <span className="notification-symbol" aria-hidden="true">✓</span>
      <div className="notification-content"><strong>{t('languages.deleted')}</strong><span>{langName(t, row.course.code, row.course.name)} · {langName(t, row.course.native_language.code, row.course.native_language.name)}{row.course.helper_languages.length > 0 && ` · ${row.course.helper_languages.map(h => langName(t, h.code, h.name)).join(', ')}`}</span>{errors[row.token] && <p role="alert">{errors[row.token]}</p>}</div>
      <button className="notification-action" disabled={busy.includes(row.token)} onClick={() => void undo(row.token)}>{t('languages.undo')}</button>
      <div className="notification-time" aria-hidden="true" style={{transform: `scaleX(${Math.max(0, Math.min(1, (Date.parse(row.expires_at) - now) / 8000))})`}}/>
    </section>)}
  </div>, document.body)
}
