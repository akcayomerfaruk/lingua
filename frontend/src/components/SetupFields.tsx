import { useTranslation } from 'react-i18next'
import { usePhone } from '../hooks/useWideScreen'
import { ReadingSelect } from './ReadingSelect'
import { SegmentedControl } from './SegmentedControl'
import { SmoothHeight } from './SmoothHeight'

/** The topic is left to the AI or written here. On a phone the choice is one line like the others. */
export function TopicField({
  custom,
  onCustom,
  value,
  onChange,
}: {
  custom: boolean
  onCustom: (custom: boolean) => void
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const phone = usePhone()
  return (
    <section className="reading-topic-choice" aria-label={t('reading.topic')}>
      {phone ? (
        <ReadingSelect
          label={t('reading.topic')}
          value={custom ? 'custom' : 'auto'}
          onChange={(next) => onCustom(next === 'custom')}
          options={[
            { value: 'auto', label: t('reading.topicAutomatic') },
            { value: 'custom', label: t('reading.topicCustom') },
          ]}
        />
      ) : (
        <div className="reading-topic-heading">
          <span>{t('reading.topic')}</span>
          <SegmentedControl
            label={t('reading.topic')}
            value={custom}
            onChange={onCustom}
            options={[
              { value: false, label: t('reading.topicAutomatic') },
              { value: true, label: t('reading.topicCustom'), controls: 'custom-topic' },
            ]}
          />
        </div>
      )}
      <SmoothHeight open={custom}>
        <input
          id="custom-topic"
          className="reading-topic-input"
          aria-label={t('reading.topic')}
          value={value}
          maxLength={500}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t('reading.topicPlaceholder')}
        />
      </SmoothHeight>
    </section>
  )
}

/** Five lengths: boxes side by side, or on a phone a slider with one stop for each. */
export function LengthField<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; name: string; amount: string }[]
  onChange: (value: T) => void
}) {
  const phone = usePhone()
  if (!phone)
    return (
      <div className="reading-field">
        <span>{label}</span>
        <SegmentedControl
          className="is-boxed reading-lengths"
          label={label}
          value={value}
          onChange={onChange}
          options={options.map((option) => ({
            value: option.value,
            label: (
              <>
                {option.name}
                <small>{option.amount}</small>
              </>
            ),
          }))}
        />
      </div>
    )
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const { name, amount } = options[index]
  return (
    <label className="length-slider">
      <span>{label}</span>
      <output>
        {name} · {amount}
      </output>
      <span className="length-slider-track">
        {options.map((option) => (
          <i key={option.value} aria-hidden="true" />
        ))}
        <input
          type="range"
          min={0}
          max={options.length - 1}
          step={1}
          value={index}
          aria-label={label}
          aria-valuetext={`${name}, ${amount}`}
          onChange={(event) => onChange(options[Number(event.target.value)].value)}
        />
      </span>
    </label>
  )
}
