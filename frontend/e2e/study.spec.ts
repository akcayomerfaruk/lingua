import { expect, test, type Page } from '@playwright/test'
import { createNotebook, editRow, inOtherTab, register } from './helpers'

// The test server writes its own lessons: "Kedi 7" is the translation of "Arrange gatto 7." or "Write gatto 7.".

const prompt = (page: Page) => page.locator('[data-study-source]')
const check = (page: Page) => page.getByRole('button', { name: 'Check answer' })
const next = (page: Page) => page.locator('.study-continue')

const openArea = (page: Page, area: string) =>
  page.locator(`.desk-nav-item[href$="/${area}"]`).click()

async function number(page: Page) {
  // The answered question stays on the screen until the next one arrives.
  await expect(next(page)).toHaveCount(0)
  return /\d+/.exec(await prompt(page).innerText())![0]
}

async function arrange(page: Page) {
  for (const word of ['Arrange', 'gatto', `${await number(page)}.`]) {
    await page.getByRole('button', { name: `Add ${word} to your sentence` }).click()
  }
  await check(page).click()
  await expect(page.locator('.study-result.is-correct')).toBeVisible()
}

async function write(page: Page, sentence?: string) {
  await page.locator('.study-writing-input').fill(sentence ?? `Write gatto ${await number(page)}.`)
  await page.locator('.lesson-answer-actions .btn-primary').click()
}

async function finishLesson(page: Page) {
  await page.getByRole('button', { name: 'Start exercises' }).click()
  for (let i = 0; i < 5; i++) {
    await arrange(page)
    await next(page).click()
  }
  for (let i = 0; i < 5; i++) {
    await write(page)
    await expect(page.locator('.study-result.is-correct')).toBeVisible()
    await next(page).click()
  }
  await expect(page.getByRole('heading', { name: 'Study completed' })).toBeVisible()
}

async function saveWord(
  page: Page,
  notebook: number,
  term: string,
  meaning: string,
): Promise<{ id: number; version: number }> {
  return inOtherTab(page, 'POST', `/api/notebooks/${notebook}/words`, {
    term,
    lexical_kind: 'word',
    part_of_speech: 'noun',
    level: 'A1',
    meanings: { tr: meaning },
    label_ids: [],
  })
}

test('a word goes from today through a lesson into statistics and back as a review', async ({
  page,
}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await saveWord(page, id, 'gatto', 'kedi')
  await inOtherTab(page, 'PUT', `/api/notebooks/${id}/words/${word.id}/status`, {
    status: 'learning',
  })

  const agendaRequests: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/agenda')) agendaRequests.push(request.url())
  })
  await openArea(page, 'today')
  const learning = page
    .locator('.today-agenda-section')
    .filter({ has: page.locator('#today-word_learning') })
  await expect(learning.locator('.today-agenda-count')).toHaveText('1')
  expect(agendaRequests).toHaveLength(1)
  await learning.getByRole('link', { name: /gatto/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'gatto' })).toBeVisible()
  await expect(page.locator('.context-example')).toHaveCount(6)
  await finishLesson(page)
  await expect(page.locator('.lesson-metrics dd').first()).toHaveText('5')
  await page.getByRole('button', { name: 'Back to word practice' }).click()

  await openArea(page, 'today')
  await expect(page.locator('.today-start')).toContainText('Nothing is waiting today')
  await openArea(page, 'stats')
  // Only the group with entries is shown, with one count.
  await expect(page.locator('.insights-day h4')).toHaveCount(1)
  await expect(page.locator('.journal-count')).toHaveText('1')
  await expect(page.locator('.insights-legend > span')).toHaveCount(3)
  await page.locator('.insights-word').filter({ hasText: 'kedi' }).click()
  await expect(page.getByRole('dialog', { name: 'gatto', exact: true })).toContainText('kedi')
  await page.keyboard.press('Escape')

  await inOtherTab(page, 'POST', `/api/test/notebooks/${id}/next-day`)
  await page.goto(`/languages/notebook-${id}/today`)
  const review = page
    .locator('.today-agenda-section')
    .filter({ has: page.locator('#today-word_review') })
  await expect(review.locator('.today-agenda-count')).toHaveText('1')
  await review.getByRole('link', { name: /^Review: / }).click()
  await page.getByRole('button', { name: 'Start exercises' }).click()
  await expect(check(page)).toBeVisible()
})

test('mistakes, hints, shown answers and restart', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await saveWord(page, id, 'gatto', 'kedi')
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await page.getByRole('button', { name: 'Start exercises' }).click()

  await page.getByRole('button', { name: 'Hint', exact: true }).click()
  await expect(page.locator('.study-hint')).toContainText('Start with the verb')
  await page.getByRole('button', { name: 'Show answer' }).click()
  await expect(page.locator('.study-result.is-revealed')).toContainText('Arrange gatto')
  const shown = await prompt(page).innerText()
  await next(page).click()
  await expect(prompt(page)).not.toHaveText(shown)
  for (let i = 0; i < 5; i++) {
    await arrange(page)
    await next(page).click()
  }

  await write(page, 'unclear words')
  await expect(page.locator('.study-feedback')).toContainText('could not assess this reliably')
  await write(page, 'Il gatto')
  await expect(page.locator('.study-feedback')).toContainText('Think of the colour')
  await expect(page.locator('.study-writing-input')).toHaveValue('Il gatto')
  await write(page, 'Il gatto')
  await expect(page.locator('.study-result.is-incorrect')).toContainText('The colour is missing')
  await expect(page.locator('.study-result-reference')).toContainText('Il gatto nero')
  await next(page).click()
  await expect(page.locator('.study-writing-input')).toHaveValue('')

  // Text selected in an answer can be looked up.
  await write(page)
  await page.locator('.study-result-sentence').first().selectText()
  await expect(page.locator('.reading-selection-button')).toBeVisible()

  await page.getByRole('button', { name: 'Restart' }).click()
  await page.getByRole('button', { name: 'Yes' }).click()
  await expect(page.getByRole('button', { name: 'Start exercises' })).toBeVisible()
  await expect(page.locator('.lesson-step small').first()).toHaveText('0/5')
})

test('another model can be tried when the usual one has no quota', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await saveWord(page, id, 'quota', 'kota')
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await expect(page.getByRole('alert')).toHaveText(
    'This model has reached its usage limit. Try later or choose another model.',
  )
  await page.getByRole('button', { name: 'Choose another model' }).click()
  const models = page.getByRole('dialog').locator('.grid button')
  await expect(models.filter({ hasText: 'gemini-3.8-flash' })).toHaveCount(0)
  await models.first().click()
  await expect(page.getByRole('button', { name: 'Start exercises' })).toBeVisible()
})

test('a lesson changed elsewhere is loaded again, and editing asks about its progress', async ({
  page,
}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await saveWord(page, id, 'gatto', 'kedi')
  const lessons = `/api/notebooks/${id}/lessons`
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await page.getByRole('button', { name: 'Start exercises' }).click()
  await expect(check(page)).toBeVisible()

  const lesson = await inOtherTab(page, 'POST', lessons, { word_id: word.id })
  await inOtherTab(page, 'POST', `${lessons}/${lesson.id}/actions`, {
    request_id: crypto.randomUUID(),
    version: lesson.version,
    action: 'hint',
  })
  await page.getByRole('button', { name: 'Show answer' }).click()
  await expect(page.getByRole('alert')).toContainText('This session changed elsewhere')
  await expect(page.locator('.study-hint')).toContainText('Start with the verb')
  await arrange(page)

  await page.goto(`/languages/notebook-${id}/words`)
  await editRow(page, 'gatto')
  const dialog = page.getByRole('dialog')
  await dialog
    .locator('.entry-form-section')
    .first()
    .locator('input.input')
    .nth(1)
    .fill('erkek kedi')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('This entry has an ongoing study.', { exact: false })).toBeVisible()
})

test('topics: picker, search and lesson', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  for (const [title, level] of [
    ['Articoli', 'A1'],
    ['Verbi', 'B1'],
  ]) {
    await inOtherTab(page, 'POST', `/api/notebooks/${id}/topics`, {
      title,
      description: `${title} hakkında`,
      level,
      label_ids: [],
    })
  }
  await page.goto(`/languages/notebook-${id}/study`)
  await page.locator('.study-option').nth(1).click()
  const cards = page.locator('.study-picker-grid article')
  await page.getByRole('button', { name: 'Learn', exact: true }).click()
  await expect(cards).toHaveCount(2)
  await page.getByRole('searchbox').fill('Verb')
  await expect(cards).toHaveCount(1)
  await cards.getByRole('button', { name: /Verbi/ }).click()
  await finishLesson(page)
  await page.getByRole('button', { name: 'Back to topic practice' }).click()
  await page.goto(`/languages/notebook-${id}/study/topics?mode=learn&filter=today`)
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Verbi')
  await page.goto(`/languages/notebook-${id}/study/topics?mode=review`)
  await expect(cards).toHaveCount(0)
})
