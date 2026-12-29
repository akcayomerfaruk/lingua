// The app was called Lingua before: what this browser remembered under that name moves to the new one.
try {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith('lingua.')) continue
    const renamed = key.replace('lingua.', 'vocafolio.')
    // Drafts of the temporary practices were never meant to last.
    if (!key.startsWith('lingua.practice.') && localStorage.getItem(renamed) === null)
      localStorage.setItem(renamed, localStorage.getItem(key)!)
    localStorage.removeItem(key)
  }
} catch {
  /* Storage may be disabled; the app then starts with its defaults. */
}
