/** Set by `npm run dev:java`; without it the app talks to the Python backend. */
export const isJava = import.meta.env.VITE_BACKEND === 'java'

/** What the chosen backend can do. Pages hide the rest instead of showing buttons that fail. */
export const features = {
  accounts: isJava,
  liveSpeaking: !isJava,
  /** Addresses of retired pages that may still be bookmarked. */
  oldAddresses: !isJava,
  customLanguages: !isJava,
}
