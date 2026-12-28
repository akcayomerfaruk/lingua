import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'

export function ImportPreview({
  rows,
}: {
  rows: { title: string; fields: { label: string; value: string }[] }[]
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(rows.length / 10))
  const current = Math.min(page, pages - 1)
  return (
    <section aria-label={t('library.preview')} className="import-entries">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="book-kicker">{t('library.preview')}</h3>
        {pages > 1 && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              className="btn-icon pager-arrow"
              disabled={current === 0}
              aria-label={t('words.previousPage')}
              onClick={() => setPage(current - 1)}
            >
              <NavigationIcon name="previous" />
            </button>
            <span>
              {current + 1} / {pages}
            </span>
            <button
              type="button"
              className="btn-icon pager-arrow"
              disabled={current + 1 >= pages}
              aria-label={t('words.nextPage')}
              onClick={() => setPage(current + 1)}
            >
              <NavigationIcon name="next" />
            </button>
          </div>
        )}
      </div>
      <div className="import-preview content-appear" key={current}>
        {rows.slice(current * 10, current * 10 + 10).map((row, index) => (
          <article key={index}>
            <h4>{row.title}</h4>
            <dl>
              {row.fields.map((field, index) => (
                <div key={index}>
                  <dt>{field.label}</dt>
                  <dd>{field.value || '—'}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </section>
  )
}
