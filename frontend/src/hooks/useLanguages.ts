import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { languagesApi, type CourseInput, type PendingCourseDeletion } from '../api/languages'

const KEY = ['languages']

/**
 * The notebooks. Every page needs them to know which one is open, and that hardly ever changes, so they
 * are not asked for again on each page; creating, sorting and deleting refresh them. `counts` is for
 * the shelf, which also shows how much is in them.
 */
export function useLanguages({ counts = false } = {}) {
  return useQuery({
    queryKey: KEY,
    queryFn: languagesApi.list,
    staleTime: counts ? 0 : 5 * 60 * 1000,
  })
}

export function useCatalog() {
  return useQuery({ queryKey: ['languages', 'catalog'], queryFn: languagesApi.catalog })
}

export function useCreateLanguage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: CourseInput) => languagesApi.create(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useReorderLanguages() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: number[]) => languagesApi.reorder(ids),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteLanguage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => languagesApi.scheduleDeletion(id),
    onSuccess: async (deletion) => {
      qc.setQueryData<PendingCourseDeletion[]>(['course-deletions'], (rows) => [
        ...(rows ?? []).filter((row) => row.token !== deletion.token),
        deletion,
      ])
      await Promise.all([
        qc.invalidateQueries({ queryKey: KEY }),
        qc.invalidateQueries({ queryKey: ['course-deletions'] }),
      ])
    },
  })
}
