import { readFileSync } from 'node:fs'
import { expect, test as base, type Locator, type Page } from '@playwright/test'
import { inOtherTab } from './helpers'

export { expect }

export const locale = (code: string) =>
  JSON.parse(readFileSync(new URL(`../src/i18n/${code}.json`, import.meta.url), 'utf8'))
export const en = locale('en')

/** The question at the end of a practice starts with not keeping it. */
export const keepRecord = (page: Page) =>
  page.getByRole('dialog').getByRole('radio', { name: en.reading.history.keep, exact: true })

/** Chooses a playback speed, such as "0.75", in the player or panel. */
export async function chooseSpeed(player: Locator, rate: string) {
  await player.locator('.notebook-speed-button').click()
  await player
    .getByRole('group', { name: en.studio.speed, exact: true })
    .getByRole('button', { name: `${rate}×`, exact: true })
    .click()
}

type Answer = ReturnType<typeof inOtherTab>
type Call = (path: string, data?: unknown) => Answer

export interface Notebook {
  id: number
  /** Address of its pages, without the host. */
  base: string
  /** Full address of its data, as the page requests it. */
  api: string
  get: Call
  post: Call
  put: Call
  delete: Call
  addWord: (term: string, meaning: string, more?: object) => Answer
  addTopic: (title: string, description: string, more?: object) => Answer
  /** The study pages list only what is being learned. */
  startLearning: (kind: 'words' | 'topics', id: number) => Answer
}

/** Gives each test, whether it asks for it or not, its own learner with an English-Turkish notebook, made without the pages to start fast. */
export const test = base.extend<{ nb: Notebook }>({
  nb: [
    async ({ page, baseURL }, provide) => {
      // The same start on every machine; a test that needs a voice asks for it (`withDeviceVoice`).
      await page.addInitScript(() => {
        SpeechSynthesis.prototype.getVoices = () => []
      })
      await page.request.get('/api/auth/csrf')
      await inOtherTab(page, 'POST', '/api/auth/register', {
        email: `user-${crypto.randomUUID()}@example.com`,
        password: 'correct horse battery',
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
      const { id } = await inOtherTab(page, 'POST', '/api/notebooks', {
        target_language: 'en',
        native_language: 'tr',
        helper_languages: [],
        color: 'sage',
      })
      const api = `${baseURL}/api/notebooks/${id}`
      const post: Call = (path, data) => inOtherTab(page, 'POST', path, data)
      await provide({
        id,
        base: `/languages/notebook-${id}`,
        api,
        post,
        get: (path) => inOtherTab(page, 'GET', path),
        put: (path, data) => inOtherTab(page, 'PUT', path, data),
        delete: (path) => inOtherTab(page, 'DELETE', path),
        addWord: (term, meaning, more) =>
          post(`${api}/words`, {
            term,
            lexical_kind: 'word',
            meanings: { tr: meaning },
            label_ids: [],
            ...more,
          }),
        addTopic: (title, description, more) =>
          post(`${api}/topics`, { title, description, label_ids: [], ...more }),
        startLearning: (kind, entry) =>
          inOtherTab(page, 'PUT', `${api}/${kind}/${entry}/status`, { status: 'learning' }),
      })
    },
    { auto: true },
  ],
})
