import { useTranslation } from 'react-i18next'
import type { StudyMode } from '../lib/studyMode'

export function StudyModeChoice({
  mode,
  onChange,
  disabled = false,
}: {
  mode: StudyMode | null
  onChange: (mode: StudyMode) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div
      className="study-mode-choice"
      role="group"
      aria-label={`${t('todayAgenda.repeat')} / ${t('todayAgenda.learn')}`}
    >
      {(['review', 'learn'] as const).map((value) => (
        <button
          key={value}
          type="button"
          className={`study-mode-option ${mode === value ? 'is-selected' : ''}`}
          aria-pressed={mode === value}
          disabled={disabled}
          onClick={() => onChange(value)}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {value === 'review' ? (
              <>
                <path d="M3 10a9 9 0 1 1 2.7 8.4" />
                <path d="M3 4v6h6" />
              </>
            ) : (
              <>
                <path d="M12 6c-2-2-6-2-10-1v15c4-1 8-1 10 1 2-2 6-2 10-1V5c-4-1-8-1-10 1Z" />
                <path d="M12 6v15" />
              </>
            )}
          </svg>
          <span>{t(value === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}</span>
        </button>
      ))}
    </div>
  )
}
