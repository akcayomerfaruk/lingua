import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ReadingSelect } from './ReadingSelect'

export type StudyHistoryOrder = 'newest' | 'oldest'

export function StudyHistorySort({
  value,
  onChange,
}: {
  value: StudyHistoryOrder
  onChange: (value: StudyHistoryOrder) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="study-search-options">
      <ReadingSelect
        label={t('listening.sort')}
        value={value}
        options={(['newest', 'oldest'] as const).map((order) => ({
          value: order,
          label: t(`listening.${order}`),
        }))}
        onChange={(order) => onChange(order === 'oldest' ? 'oldest' : 'newest')}
      />
    </div>
  )
}

export function StudyHistoryDays<T>({
  items,
  locale,
  timestamp,
  renderEntry,
}: {
  items: T[]
  locale?: string
  timestamp: (item: T) => string
  renderEntry: (item: T) => ReactNode
}) {
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const days = new Map<string, { timestamp: string; items: T[] }>()
  for (const item of items) {
    const value = timestamp(item)
    const day = date.format(new Date(value))
    const group = days.get(day)
    if (group) group.items.push(item)
    else days.set(day, { timestamp: value, items: [item] })
  }

  return (
    <div>
      {Array.from(days, ([day, group]) => (
        <section className="study-history-day" key={day}>
          <h2>
            <time dateTime={group.timestamp}>{day}</time>
          </h2>
          <ul className="study-history-list">{group.items.map(renderEntry)}</ul>
        </section>
      ))}
    </div>
  )
}
