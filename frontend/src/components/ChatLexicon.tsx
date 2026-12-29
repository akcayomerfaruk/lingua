import { useCallback, type RefObject } from 'react'
import { practiceApi } from '../api/practice'
import type { LexiconSource } from '../hooks/useLexicon'
import { TextLexicon } from './TextLexicon'

/** Looks up expressions in stored messages; the server reads the message itself. */
export function ChatLexicon({
  courseId,
  sessionId,
  container,
  target,
  disabled,
}: {
  courseId: number
  sessionId: number
  container: RefObject<HTMLDivElement | null>
  target?: string
  disabled?: boolean
}) {
  const sourceOf = useCallback(
    (message: HTMLElement): LexiconSource | null => {
      const id = message.dataset.messageId
      // A message that is not stored yet has no id.
      if (!id) return null
      const message_revision = Number(message.dataset.messageRevision) || 1
      return {
        key: `${id}:${message_revision}`,
        explain: (selection) =>
          practiceApi.explainChat(courseId, sessionId, id, { message_revision, ...selection }),
      }
    },
    [courseId, sessionId],
  )
  return (
    <TextLexicon
      courseId={courseId}
      container={container}
      target={target}
      disabled={disabled}
      marker="[data-message-id]"
      sourceOf={sourceOf}
    />
  )
}
