import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { modes, practiceApi, type PracticeMode } from '../api/practice'


export function PracticeJournal({courseId, base, days = 30, compact = false}: {courseId: number; base: string; days?: number; compact?: boolean}) {
  const { t } = useTranslation()
  const summary = useQuery({queryKey: ['practice-summary', courseId, days], queryFn: () => api.get<{mode: PracticeMode; status: string; count: number}[]>(`/languages/${courseId}/practice-summary?days=${days}`), enabled: !compact})
  const history = useQuery({queryKey: ['practice-history', courseId], queryFn: () => practiceApi.history(courseId)})
  const recent = history.data?.filter(x => x.mode !== 'reading' && (!compact || (x.status === 'active' && !x.archived))).slice(0, compact ? 2 : 5)
  if (compact && !recent?.length) return null
  return <section className="studio-journal"><div className="studio-topline"><h2>{t(compact ? 'desk.resume' : 'studio.history')}</h2><Link to={`${base}/study`}>{t('desk.study')}</Link></div>
    {!compact && <><p className="studio-note">{t('studio.journalHint', {days})}</p>{summary.isError ? <button className="btn-secondary" onClick={() => void summary.refetch()}>{t('insights.retry')}</button> : <div className="studio-journal-counts">{modes.filter(mode => mode !== 'reading').map(mode => <div key={mode}><strong>{summary.isLoading ? '—' : summary.data?.filter(x => x.mode === mode && x.status === 'completed').reduce((n, x) => n + x.count, 0) ?? 0}</strong><span>{t(`studio.modes.${mode}`)}</span></div>)}</div>}</>}
    {history.isError ? <button className="btn-secondary" onClick={() => void history.refetch()}>{t('insights.retry')}</button> : <div className="studio-history">{recent?.map(row => <Link key={row.id} to={`${base}/study/${row.mode === 'grammar' ? 'topics' : row.mode}/${row.id}`}><strong>{row.topic || t(`studio.modes.${row.mode}`)}</strong><span>{t(row.status === 'active' ? 'desk.resume' : 'studio.completed')}</span></Link>)}</div>}
  </section>
}
