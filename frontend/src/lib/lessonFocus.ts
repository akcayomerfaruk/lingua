import pluralize from 'pluralize'

export function lessonFocusPattern(
  term: string,
  partOfSpeech: string,
  language: string,
): RegExp | null {
  const word = term.trim()
  if (!word) return null
  const forms = new Set([word])
  // Plural rules are English-only and apply to a single noun, never a verb,
  // a phrase, or an unrelated word that merely contains the same letters.
  if (
    language.toLowerCase().split(/[-_]/)[0] === 'en' &&
    partOfSpeech === 'noun' &&
    /^[\p{L}\p{M}]+$/u.test(word)
  ) {
    forms.add(pluralize.plural(word))
  }
  const alternatives = [...forms]
    .sort((a, b) => b.length - a.length)
    .map((form) => form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${alternatives})(?![\\p{L}\\p{M}\\p{N}])`, 'giu')
}
