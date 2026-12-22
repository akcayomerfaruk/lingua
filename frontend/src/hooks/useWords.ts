import { keepPreviousData, queryOptions, useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'

import { wordsApi, type WordImportRequest, type WordInput, type WordPageQuery, type WordQuery } from '../api/words'
import type { LearningStatus } from '../types'

function base(languageId: number) {
  return ['languages', languageId, 'words'] as const
}

async function refreshStatusDependents(qc: ReturnType<typeof useQueryClient>, languageId: number) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: base(languageId) }),
    qc.invalidateQueries({ queryKey: ['languages', languageId, 'learning-session'] }),
    qc.invalidateQueries({ queryKey: ['languages', languageId, 'review-overview'] }),
    qc.invalidateQueries({ queryKey: ['languages', languageId, 'stats'] }),
  ])
}

export function useWords(languageId: number, query?: WordQuery) {
  return useQuery({
    queryKey: [...base(languageId), query ?? {}],
    queryFn: () => wordsApi.list(languageId, query),
    enabled: languageId > 0,
  })
}

export function wordPageQueryOptions(languageId: number, query: WordPageQuery) {
  return queryOptions({
    queryKey: [...base(languageId), 'page', query],
    queryFn: () => wordsApi.page(languageId, query),
    enabled: languageId > 0,
  })
}

export function useWordPage(languageId: number, query: WordPageQuery) {
  return useQuery({
    ...wordPageQueryOptions(languageId, query),
    placeholderData: keepPreviousData,
  })
}

export function wordDetailKey(languageId: number, wordId: number | null) {
  return [...base(languageId), 'detail', wordId] as const
}

export function useWordDetail(languageId: number, wordId: number | null) {
  return useQuery({
    queryKey: wordDetailKey(languageId, wordId),
    queryFn: () => wordsApi.get(languageId, wordId!),
    enabled: languageId > 0 && wordId != null,
  })
}

export function useWordCounts(languageId: number) {
  return useQuery({
    queryKey: [...base(languageId), 'counts'],
    queryFn: () => wordsApi.counts(languageId),
    enabled: languageId > 0,
  })
}

export function useDueWordCount(languageId: number) {
  return useQuery({
    queryKey: [...base(languageId), 'due'],
    queryFn: () => wordsApi.dueCount(languageId),
    enabled: languageId > 0,
  })
}

export function useSetWordStatus(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: [...base(languageId), 'status'],
    mutationFn: ({ wordId, status }: { wordId: number; status: LearningStatus }) =>
      wordsApi.setStatus(languageId, wordId, status),
    onSuccess: () => refreshStatusDependents(qc, languageId),
  })
}

/** Statuses chosen but not yet confirmed by the server, so a row can show them at once. */
export function usePendingWordStatuses(languageId: number) {
  const pending = useMutationState({
    filters: { mutationKey: [...base(languageId), 'status'], status: 'pending' },
    select: mutation => mutation.state.variables as { wordId: number; status: LearningStatus },
  })
  return new Map(pending.map(item => [item.wordId, item.status]))
}

export function useCreateWord(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: WordInput) => wordsApi.create(languageId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: base(languageId) }),
  })
}

export function useImportWords(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: WordImportRequest) => wordsApi.importBatch(languageId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: base(languageId) })
      // Import yeni bir etiket olusturmus olabilir.
      qc.invalidateQueries({ queryKey: ['languages', languageId, 'labels'] })
    },
  })
}

export function useUpdateWord(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ wordId, data }: { wordId: number; data: Partial<WordInput> }) =>
      wordsApi.update(languageId, wordId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: base(languageId) }),
  })
}

export function useDeleteWord(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (wordId: number) => wordsApi.remove(languageId, wordId),
    onSuccess: () => qc.invalidateQueries({ queryKey: base(languageId) }),
  })
}

export function useAddWordLabel(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ wordId, labelId }: { wordId: number; labelId: number }) =>
      wordsApi.addLabel(languageId, wordId, labelId),
    onSuccess: () => qc.invalidateQueries({ queryKey: base(languageId) }),
  })
}

export function useRemoveWordLabel(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ wordId, labelId }: { wordId: number; labelId: number }) =>
      wordsApi.removeLabel(languageId, wordId, labelId),
    onSuccess: () => qc.invalidateQueries({ queryKey: base(languageId) }),
  })
}
