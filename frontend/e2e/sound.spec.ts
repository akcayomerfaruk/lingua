import { expect, test, type Page } from '@playwright/test'
import { installSoundHarness } from './soundHarness'
import { createNotebook, inOtherTab, openRecord, register, select } from './helpers'
import { keepRecord } from './notebook'

// In the test server the first option of every question is the right one, and speech is a plain tone.

async function practiced(page: Page, id: number) {
  const days: { practiced: number }[] = await inOtherTab(
    page,
    'GET',
    `/api/notebooks/${id}/stats/daily`,
  )
  return days.at(-1)?.practiced
}

async function answer(page: Page, n: number, option: string) {
  const question = page.locator('.reading-question').nth(n - 1)
  await question.getByText(option, { exact: true }).click()
  await page.getByRole('button', { name: 'Check answers' }).click()
  await expect(question.locator('.reading-question-feedback')).toBeVisible()
}

const seconds = (page: Page, player: string) =>
  expect
    .poll(() =>
      page.locator(`${player} audio`).evaluate((audio: HTMLAudioElement) => audio.duration),
    )
    .toBeGreaterThan(0.5)

test('a listening is prepared, answered, continued later and deleted', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await page.goto(`/languages/notebook-${id}/study`)
  await expect(page.locator('.study-option')).toHaveCount(9)
  await page.locator('.study-option[href$="/study/listening"]').click()
  await page.getByRole('button', { name: 'Start listening' }).click()
  await expect(page.getByRole('status')).toContainText(
    'The target was 2:00. The audio is 0:01 long.',
  )
  await page.getByRole('button', { name: 'Continue with this audio' }).click()
  await expect(page).toHaveURL(/\/study\/listening\/\d+$/)
  const address = page.url()
  await expect(page.locator('.notebook-player')).toBeVisible()
  await seconds(page, '.notebook-player')

  const listening = `/api/notebooks/${id}/listening/${address.split('/').at(-1)}`
  expect(JSON.stringify(await inOtherTab(page, 'GET', listening))).not.toContain('Açıklama')
  await answer(page, 1, 'Sbagliata 1')
  expect(await practiced(page, id)).toBe(0)

  await page.goto(`/languages/notebook-${id}/study/listening/history`)
  await openRecord(page)
  await expect(page.locator('.reading-question-feedback')).toHaveCount(1)
  for (const n of [2, 3, 4]) await answer(page, n, `Giusta ${n}`)
  await expect.poll(() => practiced(page, id)).toBe(1)

  await page.goto(`/languages/notebook-${id}/study/listening/history`)
  await page.locator('.study-history-delete').click()
  await page.getByRole('dialog').locator('.confirmation-accept').click()
  await expect(page.locator('.study-history-entry')).toHaveCount(0)
})

test('a word of the listening text is collected', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await page.goto(`/languages/notebook-${id}/study/listening`)
  await page.locator('.reading-lengths button').first().click()
  await page.getByRole('button', { name: 'Start listening' }).click()
  await expect(page).toHaveURL(/\/study\/listening\/\d+$/)
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  // The sentence being heard is marked in the text without touching it.
  const spoken = () =>
    page.evaluate(() => {
      const [range] = CSS.highlights.get('spoken-sentence') ?? []
      return (range as Range | undefined)?.toString() ?? ''
    })
  const hear = (share: number) =>
    page.locator('.notebook-player audio').evaluate((audio: HTMLAudioElement, part) => {
      audio.currentTime = audio.duration * part
    }, share)
  expect(await spoken()).toBe('')
  await seconds(page, '.notebook-player')
  await hear(0.02)
  await expect.poll(spoken).toMatch(/^Marco va al mare/)
  await hear(0.98)
  await expect.poll(spoken).not.toMatch(/^Marco|^$/)
  await select(page.locator('.listening-source'), 'mare')
  await page.locator('.reading-selection-button').click()
  await expect(page.getByRole('dialog')).toContainText('deniz')
})

test('a shadowing text moves to pronunciation, is recorded, reviewed and kept', async ({
  page,
}) => {
  await installSoundHarness(page)
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await page.goto(`/languages/notebook-${id}/study/shadowing`)
  await page.getByRole('button', { name: 'Start shadowing' }).click()
  await expect(page).toHaveURL(/\/study\/shadowing\/-\d+$/)
  await page.getByRole('button', { name: 'Prepare recording' }).click()
  await seconds(page, '.sound-reference')
  await expect(page.locator('.sound-passage')).toContainText('Il gatto dorme sul letto.')

  const syntheses: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/audio?'))
      syntheses.push(request.url())
  })
  await page.getByRole('button', { name: 'Practise pronunciation with this text' }).click()
  await expect(page).toHaveURL(/\/study\/pronunciation\/-\d+$/)
  await page.getByRole('button', { name: 'Load saved recording' }).click()
  await seconds(page, '.sound-reference')
  expect(syntheses).toEqual([])

  await page.getByRole('button', { name: 'Start recording' }).click()
  await page.getByRole('button', { name: 'Stop recording' }).click()
  const uploaded = page.waitForRequest((request) => request.url().includes('/recordings?'))
  await page.getByRole('button', { name: 'Use this recording' }).click()
  expect((await uploaded).headers()['content-type']).toBe('audio/wav')
  const take = page.locator('.sound-take-card')
  await expect(take).toHaveCount(1)
  await seconds(page, '.sound-take-card')
  await take.getByRole('button', { name: 'Review recording' }).click()
  await expect(take.locator('.sound-feedback')).toContainText('Anlaşılır bir okuma.')

  await page.getByRole('button', { name: 'Finish this session' }).click()
  const dialog = page.getByRole('dialog')
  await keepRecord(page).check()
  await dialog.getByRole('button', { name: 'Finish', exact: true }).click()
  await expect(page).toHaveURL(/\/study\/pronunciation\/history$/)
  expect(await practiced(page, id)).toBe(1)
  await openRecord(page)
  await expect(page.locator('.sound-feedback')).toContainText('Anlaşılır bir okuma.')
  await seconds(page, '.sound-take-card')
  await expect(page.getByRole('button', { name: 'Start recording' })).toHaveCount(0)
})
