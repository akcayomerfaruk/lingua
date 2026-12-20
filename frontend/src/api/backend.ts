/** Set by `npm run dev:java`; without it the app talks to the Python backend. */
export const isJava = import.meta.env.VITE_BACKEND === 'java'

/** What the chosen backend can do. Pages hide the rest instead of showing buttons that fail. */
export const features = {
  accounts: isJava,
  /** Reading, listening, writing, chat, speaking, shadowing and pronunciation. */
  practiceAreas: !isJava,
  /** Explaining and saving a word selected in a lesson sentence. */
  lessonLexicon: !isJava,
  suggestions: !isJava,
  aiSettings: !isJava,
  customLanguages: !isJava,
}
