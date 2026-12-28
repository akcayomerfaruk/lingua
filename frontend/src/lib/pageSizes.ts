export const LIST_PAGE_SIZES = [5, 10, 25, 50, 100] as const
export type ListPageSize = (typeof LIST_PAGE_SIZES)[number]
