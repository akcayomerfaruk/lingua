import { useTranslation } from 'react-i18next'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import { LIST_PAGE_SIZES, type ListPageSize } from '../lib/pageSizes'
import { NavigationIcon } from './NavigationIcon'
import { PageSizeSelect } from './PageSizeSelect'

/** What is shown and the pages, on one line. How many are shown at once is chosen with the filters;
    a list without a filter menu offers it here. */
export function ListPagination({
  kind,
  page,
  shownPage = page,
  pageSize,
  total,
  totalPages,
  onPage,
  onPageSize,
}: {
  kind: 'words' | 'topics'
  page: number
  /** The page whose entries are on screen, while the requested one is still loading. */
  shownPage?: number
  pageSize: ListPageSize
  total: number
  totalPages: number
  onPage: (page: number) => void
  onPageSize?: (size: ListPageSize) => void
}) {
  const { t } = useTranslation()
  const row = useSlidingIndicator<HTMLElement>(`${page}/${totalPages}`, currentPage)
  const start = (shownPage - 1) * pageSize + 1
  const end = Math.min(total, shownPage * pageSize)
  let first = Math.max(1, page - 2)
  const last = Math.min(totalPages, first + 4)
  first = Math.max(1, last - 4)
  const pages = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index)

  return (
    <div className="library-pagination">
      <span>{t(`${kind}.resultRange`, { start, end, total })}</span>
      {onPageSize && total > LIST_PAGE_SIZES[0] && (
        <div className="library-page-size">
          <span>{t('words.perPage')}</span>
          <PageSizeSelect
            value={pageSize}
            sizes={LIST_PAGE_SIZES}
            onChange={onPageSize}
            label={t('words.perPage')}
          />
        </div>
      )}
      {totalPages > 1 && (
        <nav ref={row} aria-label={t(`${kind}.pagination`)}>
          <span className="pager-indicator" aria-hidden="true" />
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
  )
}

function currentPage(row: HTMLElement) {
  return row.querySelector<HTMLElement>('[aria-current="page"]')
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
      className={`pager-page grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm font-medium transition ${value === current ? 'cursor-default text-white' : 'cursor-pointer text-slate-500 hover:bg-sage-50 hover:text-sage-700'}`}
    >
      {value}
    </button>
  )
}
