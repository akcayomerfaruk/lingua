import { useState } from 'react'

/** What a new practice may take from the notebook: nothing, a selection made for it, or chosen entries. */
export function useNotebookSources() {
  const [source, setSource] = useState('free')
  const [wordMode, setWordMode] = useState('auto')
  const [topicMode, setTopicMode] = useState('auto')
  const [wordIds, setWordIds] = useState<number[]>([])
  const [topicIds, setTopicIds] = useState<number[]>([])
  return {
    source,
    setSource,
    wordMode,
    setWordMode,
    topicMode,
    setTopicMode,
    wordIds,
    setWordIds,
    topicIds,
    setTopicIds,
    /** The notebook is chosen, but nothing in it. */
    incomplete:
      source === 'notebook' &&
      ((wordMode === 'none' && topicMode === 'none') ||
        (wordMode === 'manual' && !wordIds.length) ||
        (topicMode === 'manual' && !topicIds.length)),
    /** The same choices as the server expects them. */
    request: {
      source,
      word_selection: wordMode,
      topic_selection: topicMode,
      word_ids: wordIds,
      topic_ids: topicIds,
    },
  }
}

export type NotebookSources = ReturnType<typeof useNotebookSources>
