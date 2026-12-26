import { useEffect, useState, type RefObject } from 'react'
import { sentenceTimes, type SpokenSentence } from '../lib/sentenceTimes'

const HIGHLIGHT = 'spoken-sentence'

/** The part of an element's text between two offsets, whatever elements it is made of. */
function rangeOf(root: HTMLElement, start: number, end: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let passed = 0
  let opened = false
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent!.length
    if (!opened && start < passed + length) {
      range.setStart(node, start - passed)
      opened = true
    }
    if (opened && end <= passed + length) {
      range.setEnd(node, end - passed)
      return range
    }
    passed += length
  }
  return null
}

/**
 * Marks the sentence being heard in the text. It is painted over the text instead of changing it,
 * so a selection made while listening stays. Without a readable recording nothing is marked.
 */
export function useSpokenSentence({
  audio,
  url,
  text,
  language,
  container,
  active,
}: {
  audio: RefObject<HTMLAudioElement | null>
  url: string
  text: string
  language?: string
  container: RefObject<HTMLElement | null>
  /** The text is in view. */
  active: boolean
}) {
  const [found, setFound] = useState<{ url: string; sentences: SpokenSentence[] } | null>(null)
  const sentences = found?.url === url ? found.sentences : null
  const wanted = active && Boolean(url) && 'highlights' in CSS

  useEffect(() => {
    if (!wanted || sentences) return
    let stopped = false
    void fetch(url)
      .then((response) => response.arrayBuffer())
      .then((data) => new OfflineAudioContext(1, 1, 24000).decodeAudioData(data))
      .then((sound) => {
        if (stopped) return
        setFound({
          url,
          sentences: sentenceTimes(text, sound.getChannelData(0), sound.sampleRate, language),
        })
      })
      .catch(() => {
        if (!stopped) setFound({ url, sentences: [] })
      })
    return () => {
      stopped = true
    }
  }, [wanted, sentences, url, text, language])

  useEffect(() => {
    const player = audio.current
    if (!wanted || !sentences?.length || !player) return
    let shown = -1
    const mark = () => {
      const time = player.currentTime
      const index =
        time === 0 || player.ended ? -1 : sentences.findLastIndex((item) => item.from <= time)
      if (index === shown) return
      shown = index
      const sentence = sentences[index]
      const range =
        sentence && container.current && rangeOf(container.current, sentence.start, sentence.end)
      if (range) CSS.highlights.set(HIGHLIGHT, new Highlight(range))
      else CSS.highlights.delete(HIGHLIGHT)
    }
    mark()
    const events = ['timeupdate', 'seeked', 'ended'] as const
    events.forEach((name) => player.addEventListener(name, mark))
    return () => {
      events.forEach((name) => player.removeEventListener(name, mark))
      CSS.highlights.delete(HIGHLIGHT)
    }
  }, [wanted, sentences, audio, container])
}
