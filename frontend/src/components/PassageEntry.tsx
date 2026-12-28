import { useTranslation } from 'react-i18next'
import { ReadingSelect } from './ReadingSelect'
import { LEVELS } from '../lib/entryOptions'

const passageSettings = {
  level: ['auto', ...LEVELS],
  theme: ['auto', 'daily', 'science', 'fantasy', 'sport', 'cinema'],
  format: ['auto', 'story', 'article', 'news', 'dialogue', 'informative'],
}

type PassageSetting = { value: string; onChange: (value: string) => void }

export function PassageSettings(fields: Record<keyof typeof passageSettings, PassageSetting>) {
  const { t } = useTranslation()
  return (
    <div className="reading-settings-grid">
      {(['level', 'theme', 'format'] as const).map((name) => (
        <ReadingSelect
          key={name}
          label={t(`reading.${name}`)}
          {...fields[name]}
          options={passageSettings[name].map((value) => ({
            value,
            label: name === 'level' && value !== 'auto' ? value : t(`reading.options.${value}`),
          }))}
        />
      ))}
    </div>
  )
}

export function OwnPassageFields({
  title,
  text,
  label,
  onTitle,
  onText,
}: {
  title: string
  text: string
  label: string
  onTitle: (value: string) => void
  onText: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="reading-own-entry">
      <label className="reading-own-paper">
        <span className="reading-own-heading">{t('reading.ownTitleLabel')}</span>
        <input
          className="reading-own-title ruled"
          maxLength={200}
          value={title}
          onChange={(event) => onTitle(event.target.value)}
          dir="auto"
        />
      </label>
      <label className="reading-own-paper">
        <span className="reading-own-heading">{label}</span>
        <textarea
          className="reading-own-text ruled"
          rows={9}
          maxLength={15000}
          value={text}
          onChange={(event) => onText(event.target.value)}
          placeholder={t('reading.ownTextPlaceholder')}
        />
      </label>
    </div>
  )
}
