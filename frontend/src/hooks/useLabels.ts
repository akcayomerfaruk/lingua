import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { labelsApi, type LabelInput, type LabelScope } from '../api/labels'

function key(languageId: number, scope: LabelScope) {
  return ['languages', languageId, 'labels', scope] as const
}

export function useLabels(languageId: number, scope: LabelScope = 'word') {
  return useQuery({
    queryKey: key(languageId, scope),
    queryFn: () => labelsApi.list(languageId, scope),
    enabled: languageId > 0,
  })
}

export function useCreateLabel(languageId: number, scope: LabelScope = 'word') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: LabelInput) => labelsApi.create(languageId, data, scope),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(languageId, scope) }),
  })
}

export function useUpdateLabel(languageId: number, scope: LabelScope = 'word') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ labelId, data }: { labelId: number; data: LabelInput }) =>
      labelsApi.update(languageId, labelId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(languageId, scope) }),
  })
}

export function useReorderLabels(languageId: number, scope: LabelScope = 'word') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ ids, previous }: { ids: number[]; previous: number[] }) =>
      labelsApi.reorder(languageId, scope, ids, previous),
    onSettled: () => qc.invalidateQueries({ queryKey: key(languageId, scope) }),
  })
}

export function useDeleteLabel(languageId: number, scope: LabelScope = 'word') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (labelId: number) => labelsApi.remove(languageId, labelId),
    onSuccess: () => {
      // Etiket silinince kelimelerin de etiketleri degisir -> ikisini de tazele
      qc.invalidateQueries({ queryKey: key(languageId, scope) })
      qc.invalidateQueries({ queryKey: ['languages', languageId, scope === 'word' ? 'words' : 'topics'] })
    },
  })
}
