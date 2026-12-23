/** A word this long does not fit one line of a phone heading at its usual size. */
export function hasLongWord(text: string): boolean {
  return text.split(/[\s-]+/).some((word) => word.length > 16)
}
