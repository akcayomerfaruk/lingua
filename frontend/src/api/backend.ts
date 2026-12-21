/** Set by `npm run dev:java`; without it the app talks to the Python backend. */
export const isJava = import.meta.env.VITE_BACKEND === 'java'

/** What the chosen backend can do. Pages hide the rest instead of showing buttons that fail. */
export const features = {
  accounts: isJava,
  /** Listening, writing, chat, speaking, shadowing and pronunciation; reading is in both. */
  practiceAreas: !isJava,
  customLanguages: !isJava,
}
