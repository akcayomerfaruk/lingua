import { en, expect, test } from './notebook'

test('word speech plays directly at normal and half speed across list, details, reader and journal', async ({
  page,
  nb,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('lingua.uiLang', 'en')
    const w = window as unknown as Record<string, unknown>
    w.speechCalls = []
    w.speechCancels = 0
    w.speechPauses = 0
    w.speechResumes = 0
    w.SpeechSynthesisUtterance = class {
      text: string
      rate = 1
      constructor(text: string) {
        this.text = text
      }
    }
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ lang: 'en-US', name: 'Test Natural', default: true }],
        addEventListener() {},
        removeEventListener() {},
        speak(utterance: unknown) {
          ;(w.speechCalls as unknown[]).push(utterance)
        },
        cancel() {
          w.speechCancels = Number(w.speechCancels) + 1
        },
        pause() {
          w.speechPauses = Number(w.speechPauses) + 1
        },
        resume() {
          w.speechResumes = Number(w.speechResumes) + 1
        },
      },
    })
  })
  const text = 'Sound controls example'
  const word = await nb.addWord(text, 'Ses örneği', {
    part_of_speech: 'noun',
    level: 'A1',
    definition_target: 'An example for a playback test.',
    example_sentence: 'This is a sound controls example.',
    phonetic: '/saʊnd/',
    pronunciation_note_native: 'Ünlü sese dikkat et.',
    synonyms: 'sample',
  })
  await page.goto(`${nb.base}/words`)
  const rowAudio = page.locator('.notebook-row-heading')
  await expect(
    rowAudio.getByRole('button', { name: `${en.words.speakSlow}: ${text}`, exact: true }),
  ).toHaveCount(0)
  await rowAudio.getByRole('button', { name: `${en.words.speak}: ${text}`, exact: true }).click()
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/words$/)
  await page.setViewportSize({ width: 320, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.setViewportSize({ width: 1440, height: 920 })
  await page.getByRole('button', { name: text, exact: true }).click()
  const preview = page.locator('.entry-detail')
  await preview.getByText(en.detail.pronunciation, { exact: true }).click()
  await preview.getByRole('button', { name: `${en.words.speak}: ${text}`, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55)
  const cancels = await page.evaluate(
    () => (window as unknown as { speechCancels: number }).speechCancels,
  )
  await preview.getByRole('button', { name: `${en.words.speak}: ${text}`, exact: true }).click()
  await expect(preview.locator('[aria-pressed=true]')).toHaveCount(0)
  expect(
    await page.evaluate(() => (window as unknown as { speechCancels: number }).speechCancels),
  ).toBe(cancels + 1)
  await preview.getByRole('button', { name: `${en.words.speakSlow}: ${text}`, exact: true }).click()
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55 * 0.5)
  await expect(
    preview.getByRole('button', { name: `${en.words.speakSlow}: ${text}`, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => {
    const u = (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!
    u.onboundary?.({ charIndex: 6 } as SpeechSynthesisEvent)
  })
  await preview.getByRole('button', { name: `${en.words.speak}: ${text}`, exact: true }).click()
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.text,
    ),
  ).toBe(text)
  await expect(preview.locator('[aria-pressed=true]')).toHaveCount(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.getByRole('button', { name: text, exact: true }).click()
  const mobileReader = page.getByRole('dialog', { name: text, exact: true })
  await mobileReader.getByText(en.detail.pronunciation, { exact: true }).click()
  await mobileReader
    .getByRole('button', { name: `${en.words.speakSlow}: ${text}`, exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55 * 0.5)
  await mobileReader.getByRole('button', { name: en.common.close, exact: true }).click()
  await expect(mobileReader).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 920 })
  await expect(
    preview.locator('.entry-detail-group>h3, .entry-form-disclosure>summary'),
  ).toHaveText([
    en.editor.basics,
    en.editor.classification,
    en.editor.examples,
    en.detail.pronunciation,
    en.library.wordRelations,
  ])
  await expect(preview.locator('.entry-detail-group').first()).toContainText(
    'An example for a playback test.',
  )
  await preview.getByRole('button', { name: en.detail.expand, exact: true }).click()
  const reader = page.getByRole('dialog', { name: text, exact: true })
  await reader.getByText(en.detail.pronunciation, { exact: true }).click()
  await reader.getByRole('button', { name: `${en.words.speakSlow}: ${text}`, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55 * 0.5)
  await reader.getByRole('button', { name: `${en.words.speak}: ${text}`, exact: true }).click()
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55)
  const readerCancels = await page.evaluate(
    () => (window as unknown as { speechCancels: number }).speechCancels,
  )
  await reader.getByRole('button', { name: en.common.close, exact: true }).click()
  await expect(reader).toHaveCount(0)
  expect(
    await page.evaluate(() => (window as unknown as { speechCancels: number }).speechCancels),
  ).toBeGreaterThan(readerCancels)
  const day = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  await page.route('**/stats/daily', (route) =>
    route.fulfill({ json: [{ day, learned: 1, reviewed: 0, practiced: 0 }] }),
  )
  await page.route('**/stats/days/*', (route) =>
    route.fulfill({
      json: {
        day,
        learned: {
          entries: [
            {
              kind: 'word',
              id: word.id,
              name: text,
              detail: 'Ses örneği',
              part_of_speech: 'noun',
              level: 'A1',
            },
          ],
        },
        reviewed: { entries: [] },
        practice_modes: [],
      },
    }),
  )
  await page.goto(`${nb.base}/stats`)
  await page
    .locator('.insights-word')
    .filter({ has: page.getByText(text, { exact: true }) })
    .click()
  const journal = page.getByRole('dialog', { name: text, exact: true })
  await journal.getByText(en.detail.pronunciation, { exact: true }).click()
  await journal.getByRole('button', { name: `${en.words.speakSlow}: ${text}`, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55 * 0.5)
  await journal.getByRole('button', { name: `${en.words.speak}: ${text}`, exact: true }).click()
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { speechCalls: SpeechSynthesisUtterance[] }).speechCalls.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55)
  await journal.getByRole('button', { name: en.common.close, exact: true }).click()
})
