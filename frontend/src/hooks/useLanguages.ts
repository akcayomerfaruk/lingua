import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { languagesApi, type CourseInput, type CourseUpdate, type PendingCourseDeletion } from '../api/languages'

const KEY = ['languages']

export function useLanguages() {
  return useQuery({ queryKey: KEY, queryFn: languagesApi.list })
}

export function useCatalog() {
  return useQuery({ queryKey: ['languages', 'catalog'], queryFn: languagesApi.catalog })
}

export function useLanguage(id: number) {
  return useQuery({
    queryKey: ['languages', id],
    queryFn: () => languagesApi.get(id),
    enabled: Number.isFinite(id) && id > 0,
  })
}

export function useCreateLanguage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: CourseInput) => languagesApi.create(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useUpdateLanguage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: CourseUpdate }) =>
      languagesApi.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteLanguage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => languagesApi.scheduleDeletion(id),
    onSuccess: async deletion => {
      qc.setQueryData<PendingCourseDeletion[]>(['course-deletions'], rows => [...(rows ?? []).filter(row => row.token !== deletion.token), deletion])
      await Promise.all([qc.invalidateQueries({ queryKey: KEY }), qc.invalidateQueries({queryKey: ['course-deletions']})])
    },
  })
}
