/** Every field of a form that a suggestion can fill, as text. */
export type FieldValues = Record<string, string>

export type AppliedSuggestion = {
  /** What the suggestion wrote. */
  filled: FieldValues
  /** What the user had written in the fields it replaced. */
  replaced: FieldValues
}

/**
 * Puts a suggestion over the current values. A field it leaves empty keeps the user's own text and
 * only loses what the previous suggestion wrote there.
 */
export function applySuggestion(
  current: FieldValues,
  suggestion: Record<string, string | undefined>,
  previous?: AppliedSuggestion,
): { values: FieldValues; applied: AppliedSuggestion } {
  const values = { ...current }
  const applied: AppliedSuggestion = { filled: {}, replaced: {} }
  for (const [name, value] of Object.entries(suggestion)) {
    const text = current[name] ?? ''
    const own = text.trim() !== '' && text !== previous?.filled[name]
    if (value) {
      values[name] = value
      applied.filled[name] = value
      if (own && text !== value) applied.replaced[name] = text
      else if (!own && previous?.replaced[name] !== undefined)
        applied.replaced[name] = previous.replaced[name]
    } else if (!own) values[name] = previous?.replaced[name] ?? ''
  }
  return { values, applied }
}

/** Brings the user's text back, except in fields edited after the suggestion. */
export function restoreValues(current: FieldValues, applied: AppliedSuggestion): FieldValues {
  const values = { ...current }
  for (const [name, text] of Object.entries(applied.replaced))
    if (current[name] === applied.filled[name]) values[name] = text
  return values
}
