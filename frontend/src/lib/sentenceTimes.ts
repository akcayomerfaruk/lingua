/** Where a sentence stands in the text and when it is heard. */
export interface SpokenSentence {
  start: number
  end: number
  /** In seconds. */
  from: number
  to: number
}

const WINDOW = 0.01
const SHORTEST_PAUSE = 0.12

interface Pause {
  from: number
  to: number
}

function sentencesOf(text: string, language?: string) {
  const segments = new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text)
  return Array.from(segments, ({ segment, index }) => {
    const words = segment.trim()
    const start = index + segment.indexOf(words)
    return { start, end: start + words.length }
  }).filter(({ start, end }) => /[\p{L}\p{N}]/u.test(text.slice(start, end)))
}

/** The silences of a recording, and where its speech begins and ends. */
function pausesOf(samples: Float32Array, rate: number) {
  const size = Math.max(1, Math.round(rate * WINDOW))
  const levels: number[] = []
  for (let at = 0; at < samples.length; at += size) {
    const last = Math.min(samples.length, at + size)
    let sum = 0
    for (let i = at; i < last; i++) sum += samples[i] * samples[i]
    levels.push(Math.sqrt(sum / (last - at)))
  }
  const quiet = levels.reduce((highest, level) => Math.max(highest, level), 0) * 0.05
  const first = levels.findIndex((level) => level > quiet)
  const last = levels.findLastIndex((level) => level > quiet)
  const pauses: Pause[] = []
  let began = -1
  for (let i = first; i <= last; i++) {
    if (levels[i] <= quiet) {
      if (began < 0) began = i
    } else if (began >= 0) {
      if ((i - began) * WINDOW >= SHORTEST_PAUSE)
        pauses.push({ from: began * WINDOW, to: i * WINDOW })
      began = -1
    }
  }
  return { from: Math.max(0, first) * WINDOW, to: (last + 1) * WINDOW, pauses }
}

/**
 * The recording comes without times. A sentence takes about as long as its share of the letters,
 * and ends in a pause: of all pauses in order, those that fit both best are chosen.
 */
export function sentenceTimes(
  text: string,
  samples: Float32Array,
  rate: number,
  language?: string,
): SpokenSentence[] {
  const sentences = sentencesOf(text, language)
  const { from, to, pauses } = pausesOf(samples, rate)
  if (!sentences.length || to <= from) return []
  const letters = sentences.map(({ start, end }) => end - start)
  const total = letters.reduce((sum, count) => sum + count, 0)
  let heard = 0
  const expected = letters.slice(0, -1).map((count) => {
    heard += count
    return from + ((to - from) * heard) / total
  })
  const ends =
    pauses.length < expected.length ? undefined : choosePauses(expected, pauses, to - from)
  let begin = from
  return sentences.map((sentence, index) => {
    const pause = ends?.[index]
    const end = index === sentences.length - 1 ? to : (pause?.from ?? expected[index])
    const spoken = { ...sentence, from: begin, to: end }
    begin = pause?.to ?? end
    return spoken
  })
}

function choosePauses(expected: number[], pauses: Pause[], duration: number): Pause[] {
  const usual = duration / (expected.length + 1)
  const costs: number[][] = []
  const previous: number[][] = []
  expected.forEach((time, i) => {
    let best = Infinity
    let bestAt = -1
    costs.push([])
    previous.push([])
    pauses.forEach((pause, j) => {
      // Everything up to the pause before this one may end the sentence before.
      if (i > 0 && j > 0 && costs[i - 1][j - 1] < best) {
        best = costs[i - 1][j - 1]
        bestAt = j - 1
      }
      const away = Math.abs(pause.from - time) / usual
      const long = Math.min(pause.to - pause.from, 0.8)
      costs[i].push((i === 0 ? 0 : best) + away - long)
      previous[i].push(bestAt)
    })
  })
  const last = costs.length - 1
  let at = last < 0 ? -1 : costs[last].indexOf(Math.min(...costs[last]))
  const chosen: Pause[] = []
  for (let i = last; i >= 0; i--) {
    chosen.unshift(pauses[at])
    at = previous[i][at]
  }
  return chosen
}
