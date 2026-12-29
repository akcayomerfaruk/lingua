type Position = { x: number; y: number; url: string }
const STORAGE_KEY = 'vocafolio.scrollHistory'
const positions = new Map<string, Position>()

try {
  const entries: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]')
  if (Array.isArray(entries))
    for (const entry of entries.slice(-200)) {
      if (
        Array.isArray(entry) &&
        typeof entry[0] === 'string' &&
        typeof entry[1]?.url === 'string' &&
        Number.isFinite(entry[1]?.x) &&
        Number.isFinite(entry[1]?.y)
      ) {
        positions.set(entry[0], {
          x: Math.max(0, entry[1].x),
          y: Math.max(0, entry[1].y),
          url: entry[1].url,
        })
      }
    }
} catch {
  /* Session storage may be unavailable; in-memory restoration still works. */
}

export function rememberScrollPosition(key: string, url: string) {
  positions.delete(key)
  positions.set(key, { x: window.scrollX, y: window.scrollY, url })
  if (positions.size > 200) positions.delete(positions.keys().next().value!)
}

export function savedScrollPosition(key: string, url: string): Position | undefined {
  const position = positions.get(key)
  return position?.url === url ? position : undefined
}

export function persistScrollPositions() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions]))
  } catch {
    /* Memory fallback. */
  }
}

/** Navigation state that returns to the top after turning a page of a list. */
export const LIST_START = { listStart: true }
/** For an entry that takes the place of its list: it starts at the top, and Back finds the list again. */
export const ENTRY_START = { entryStart: true }
