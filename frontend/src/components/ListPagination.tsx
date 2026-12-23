import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'
import { PageSizeSelect } from './PageSizeSelect'

const LIST_PAGE_SIZES = [5, 10, 25, 50, 100] as const
export type ListPageSize = (typeof LIST_PAGE_SIZES)[number]

export function ListPagination({
  kind,
  page,
  shownPage = page,
  pageSize,
  total,
  totalPages,
  onPage,
  onPageSize,
  hideSinglePageNav = false,
}: {
  kind: 'words' | 'topics'
  page: number
  /** The page whose entries are on screen, while the requested one is still loading. */
  shownPage?: number
  pageSize: ListPageSize
  total: number
  totalPages: number
  onPage: (page: number) => void
  onPageSize: (size: ListPageSize) => void
  hideSinglePageNav?: boolean
}) {
  const { t } = useTranslation()
  const start = (shownPage - 1) * pageSize + 1
  const end = Math.min(total, shownPage * pageSize)
  let first = Math.max(1, page - 2)
  const last = Math.min(totalPages, first + 4)
  first = Math.max(1, last - 4)
  const pages = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index)

  return (
    <div className="library-pagination flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm text-slate-500">
        {t(`${kind}.resultRange`, { start, end, total })}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        {(!hideSinglePageNav || total > 5) && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span>{t('words.perPage')}</span>
            <PageSizeSelect
              value={pageSize}
              sizes={LIST_PAGE_SIZES}
              onChange={onPageSize}
              label={t('words.perPage')}
            />
          </div>
        )}
        {(!hideSinglePageNav || totalPages > 1) && (
          <nav className="flex flex-wrap items-center gap-1" aria-label={t(`${kind}.pagination`)}>
            <button
              type="button"
              className="btn-icon pager-arrow"
              disabled={page <= 1}
              onClick={() => onPage(page - 1)}
              aria-label={t('words.previousPage')}
              title={t('words.previousPage')}
            >
              <NavigationIcon name="previous" />
            </button>
            {first > 1 && (
              <>
                <PageButton value={1} current={page} onPage={onPage} />
                <span className="px-1 text-slate-300">…</span>
              </>
            )}
            {pages.map((value) => (
              <PageButton key={value} value={value} current={page} onPage={onPage} />
            ))}
            {last < totalPages && (
              <>
                <span className="px-1 text-slate-300">…</span>
                <PageButton value={totalPages} current={page} onPage={onPage} />
              </>
            )}
            <button
              type="button"
              className="btn-icon pager-arrow"
              disabled={page >= totalPages}
              onClick={() => onPage(page + 1)}
              aria-label={t('words.nextPage')}
              title={t('words.nextPage')}
            >
              <NavigationIcon name="next" />
            </button>
          </nav>
        )}
      </div>
    </div>
  )
}

function PageButton({
  value,
  current,
  onPage,
}: {
  value: number
  current: number
  onPage: (page: number) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onPage(value)}
      disabled={value === current}
      aria-current={value === current ? 'page' : undefined}
      className={`pager-page grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm font-medium transition ${value === current ? 'cursor-default bg-sage-600 text-white' : 'cursor-pointer text-slate-500 hover:bg-sage-50 hover:text-sage-700'}`}
    >
      {value}
    </button>
  )
}
