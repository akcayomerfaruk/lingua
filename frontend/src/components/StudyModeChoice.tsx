import { useTranslation } from 'react-i18next'
import type {StudyMode} from '../lib/studyMode'

export function StudyModeChoice({mode, onChange, disabled = false}: {mode: StudyMode | null; onChange: (mode: StudyMode) => void; disabled?: boolean}) {
  const {t} = useTranslation()
  return <div className="study-mode-choice">
    {(['review', 'learn'] as const).map(value => <button key={value} type="button" className={`studio-paper study-mode-option ${mode === value ? 'is-selected' : ''}`} aria-pressed={mode === value} disabled={disabled} onClick={() => onChange(value)}>
      <strong>{t(value === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</strong>
    </button>)}
  </div>
}
