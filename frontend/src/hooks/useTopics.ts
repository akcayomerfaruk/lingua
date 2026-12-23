import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'

import { topicsApi, type TopicInput } from '../api/topics'
import type { TopicStatus } from '../types'

function key(languageId: number) {
  return ['languages', languageId, 'topics'] as const
}

export function useTopics(languageId: number, enabled = true) {
  return useQuery({
    queryKey: key(languageId),
    queryFn: () => topicsApi.list(languageId),
    enabled: languageId > 0 && enabled,
  })
}

export function useCreateTopic(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: TopicInput) => topicsApi.create(languageId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(languageId) }),
  })
}

export function useUpdateTopic(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ topicId, data }: { topicId: number; data: Partial<TopicInput> }) =>
      topicsApi.update(languageId, topicId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(languageId) }),
  })
}

export function useSetTopicStatus(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: [...key(languageId), 'status'],
    mutationFn: ({ topicId, status }: { topicId: number; status: TopicStatus }) =>
      topicsApi.update(languageId, topicId, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(languageId) }),
  })
}

/** Statuses chosen but not yet confirmed by the server, so a row can show them at once. */
export function usePendingTopicStatuses(languageId: number) {
  const pending = useMutationState({
    filters: { mutationKey: [...key(languageId), 'status'], status: 'pending' },
    select: (mutation) => mutation.state.variables as { topicId: number; status: TopicStatus },
  })
  return new Map(pending.map((item) => [item.topicId, item.status]))
}

export function useDeleteTopic(languageId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (topicId: number) => topicsApi.remove(languageId, topicId),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(languageId) }),
  })
}

export function useTopicCounts(languageId: number) {
  return useQuery({
    queryKey: [...key(languageId), 'counts'],
    queryFn: () => topicsApi.counts(languageId),
    enabled: languageId > 0,
  })
}
