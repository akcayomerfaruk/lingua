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
  await expect(page.locator('.lesson-footer .lesson-strip')).toHaveCount(0)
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
  await page.locator('.lesson-footer .btn-primary').click()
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
  await expect(page.locator('.today-pile[data-group="word_learning"]')).toContainText('1 word')
  await expect(page.locator('.today-start')).toContainText('gatto')
  expect(agendaRequests).toHaveLength(1)
  await page.locator('.today-start').getByRole('link', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'gatto' })).toBeVisible()
  await expect(page.locator('.context-example')).toHaveCount(6)
  await finishLesson(page)
  await expect(page.locator('.lesson-outcome')).toContainText(
    'You wrote 5 sentences in 5 attempts.',
  )
  await expect(page.locator('.lesson-metrics dd')).toHaveText(['0', '0', '0'])
  await page.getByRole('button', { name: 'Back to word practice' }).click()

  await page.getByRole('link', { name: 'Word history' }).click()
  await expect(page).toHaveURL(/\/study\/vocabulary\/history$/)
  await expect(page.locator('.study-history-entry')).toContainText('Learned')
  await expect(page.locator('.lesson-written > li')).toHaveCount(5)
  await expect(page.locator('.study-history-delete')).toHaveCount(0)
  await page.getByRole('searchbox').fill('cane')
  await expect(page.locator('.study-history-entry')).toHaveCount(0)
  await page.getByRole('searchbox').fill('gat')
  await page.getByRole('button', { name: 'Open word' }).click()
  await expect(page.getByRole('dialog', { name: 'gatto', exact: true })).toContainText('kedi')
  await page.keyboard.press('Escape')

  await openArea(page, 'today')
  await expect(page.locator('.today-start')).toContainText('Nothing is waiting today')
  await openArea(page, 'stats')
  await expect(page.locator('.insights-day .timeline > li')).toHaveCount(1)
  // One word is enough to tell the day from an empty one.
  const today = page.locator('.insights-calendar-grid button.is-selected')
  await expect(today).toHaveClass(/intensity-1/)
  await expect(today).toHaveCSS('font-weight', '600')
  await expect(page.locator('.insights-calendar-grid .intensity-0').first()).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  )
  await page.locator('.insights-word').filter({ hasText: 'gatto' }).click()
  await expect(page.getByRole('dialog', { name: 'gatto', exact: true })).toContainText('kedi')
  await page.keyboard.press('Escape')

  await inOtherTab(page, 'POST', `/api/test/notebooks/${id}/next-day`)
  await page.goto(`/languages/notebook-${id}/today`)
  await expect(page.locator('.today-pile[data-group="word_review"]')).toContainText('1 word')
  await page.locator('.today-start').getByRole('link', { name: 'Start', exact: true }).click()
  await page.getByRole('button', { name: 'Start exercises' }).click()
  await expect(check(page)).toBeVisible()
})

test('mistakes, hints, shown answers and restart', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await saveWord(page, id, 'gatto', 'kedi')
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await page.getByRole('button', { name: 'Start exercises' }).click()

  // The hint sends a wrong word back and puts the next right one in place.
  const hint = page.locator('.lesson-hint-button')
  await expect(hint).toContainText('1')
  await page.getByRole('button', { name: 'Add gatto to your sentence' }).click()
  await hint.click()
  await expect(page.locator('.study-tile-selected')).toHaveCount(1)
  await expect(page.locator('.study-tile-selected')).toContainText('Arrange')
  await expect(page.getByText('Arrange is in place.')).toBeAttached()
  await expect(hint).toBeDisabled()
  await expect(hint).toContainText('0')
  await page.getByRole('button', { name: 'Show answer' }).click()
  await expect(page.locator('.study-result.is-revealed')).toContainText('Arrange gatto')
  const shown = await prompt(page).innerText()
  await next(page).click()
  await expect(prompt(page)).not.toHaveText(shown)
  for (let i = 0; i < 5; i++) {
    await arrange(page)
    await next(page).click()
  }

  // The parts of the sentence in order; only those asked for show their words.
  const n = await number(page)
  await expect(hint.locator('.lesson-hints-left')).toHaveCount(0)
  await hint.click()
  const help = page.locator('.study-hint')
  const part = help.getByRole('button')
  await expect(page.locator('.book-side .study-hint')).toContainText('Ked-')
  await expect(part).toHaveCount(3)
  await expect(part.nth(1)).toContainText('____')
  await expect(help).not.toContainText('write')
  await expect(hint).toContainText('1')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.book-side .study-hint')).toHaveCount(0)
  await expect(help).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.locator('.book-side .study-hint')).toBeVisible()
  await part.nth(0).focus()
  await page.keyboard.press('Enter')
  await expect(part.nth(0)).toContainText('write')
  await expect(part.nth(0)).toBeFocused()
  await expect(help).toContainText('The rest is up to you.')
  await expect(hint).toBeDisabled()
  await expect(part.nth(2)).toHaveAttribute('aria-disabled', 'true')

  await write(page, 'unclear words')
  await expect(page.locator('.study-feedback')).toContainText('could not assess this reliably')
  await write(page, 'Il gatto')
  await expect(page.locator('.study-feedback')).toContainText('Think of the colour')
  await expect(page.locator('.study-writing-input')).toHaveValue('Il gatto')
  // The cue was about the answer before, so it does not stand beside one that could not be judged.
  await write(page, 'unclear words')
  await expect(page.locator('.study-feedback')).toHaveCount(1)
  await expect(page.locator('.study-feedback')).toContainText('could not assess this reliably')
  await write(page, 'Il gatto')
  await expect(page.locator('.study-result.is-incorrect')).toContainText('The colour is missing')
  await expect(page.locator('.study-result-reference').first()).toContainText('Il gatto nero')
  await expect(page.locator('.study-result-reference.is-another')).toContainText(
    `Write gatto ${n}.`,
  )

  // What was missing can go straight into the notebook, but only if it is asked for.
  const suggestions = page.locator('.lesson-suggestions')
  await expect(suggestions.getByRole('button')).toHaveCount(2)
  await expect(suggestions).toContainText('Place of the adjective')
  const missing = suggestions.getByRole('button', { name: 'nero' })
  await missing.click()
  await expect(page.getByRole('dialog')).toContainText('siyah')
  await page.getByRole('dialog').getByRole('button', { name: 'Collect', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.operation-notification-card')).toHaveText('Collected')
  await expect(missing).toBeDisabled()
  await expect(missing).toContainText('Collected')
  await page.getByRole('button', { name: 'Collected 1' }).click()
  await page.getByRole('button', { name: 'Add 1 entry to notebook' }).click()
  await expect(page.getByRole('button', { name: 'Collected 1' })).toHaveCount(0)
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

test('after a wrong order the words that stand right are marked', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await saveWord(page, id, 'gatto', 'kedi')
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await page.getByRole('button', { name: 'Start exercises' }).click()

  for (const text of ['Arrange', `${await number(page)}.`, 'gatto']) {
    await page.getByRole('button', { name: `Add ${text} to your sentence` }).click()
  }
  await check(page).click()
  await expect(page.locator('.study-feedback')).toContainText('green words are in the right place')
  const right = page.locator('.study-tile-selected.is-right')
  await expect(right).toHaveCount(1)
  await expect(right).toContainText('Arrange')
  // Without the word in front of it nothing stands right any more.
  await right.click()
  await expect(right).toHaveCount(0)
})

test('a small slip beside the word counts, another language does not', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await saveWord(page, id, 'gatto', 'kedi')
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await page.getByRole('button', { name: 'Start exercises' }).click()
  for (let i = 0; i < 5; i++) {
    await arrange(page)
    await next(page).click()
  }
  const written = page.locator('.lesson-step small').last()

  await number(page)
  // The sentence to translate handed back, and other words of the same language.
  for (const answer of [await prompt(page).innerText(), 'bu bir kedi']) {
    await write(page, answer)
    await expect(page.locator('.study-feedback')).toContainText('Write your sentence in Italian.')
    await expect(page.locator('.study-writing-input')).toHaveValue(answer)
    await expect(written).toHaveText('0/5')
  }

  await write(page, 'gatto with a small slip')
  await expect(page.locator('.study-feedback')).toContainText('Look at the order')
  await expect(written).toHaveText('0/5')
  await write(page, 'gatto with a small slip')
  const result = page.locator('.study-result.is-correct')
  await expect(result).toContainText('You used the word correctly')
  await expect(result.locator('.study-result-reference').first()).toContainText('Il gatto dorme')
  await expect(written).toHaveText('1/5')
  await expect(next(page)).toHaveText('Next sentence')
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
  const models = page.getByRole('dialog').getByRole('radio')
  await expect(models.first()).toBeChecked()
  await expect(page.getByRole('radio', { name: 'gemini-3.8-flash', exact: true })).toHaveCount(0)
  await page.getByRole('dialog').getByRole('button', { name: 'Try again' }).click()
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
  // The word the hint placed elsewhere is here as well.
  await expect(page.locator('.study-tile-selected')).toContainText('Arrange')
  await page.locator('.study-tile-selected').click()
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
    ['Verbi', 'A2'],
  ]) {
    await inOtherTab(page, 'POST', `/api/notebooks/${id}/topics`, {
      title,
      description: `${title} hakkında`,
      level,
      label_ids: [],
    })
  }
  const { items } = await inOtherTab(page, 'GET', `/api/notebooks/${id}/topics`)
  for (const topic of items) {
    await inOtherTab(page, 'PUT', `/api/notebooks/${id}/topics/${topic.id}/status`, {
      status: 'learning',
    })
  }
  await inOtherTab(page, 'POST', `/api/notebooks/${id}/topics`, {
    title: 'Aggettivi',
    description: 'Not started',
    level: 'A2',
    label_ids: [],
  })
  await page.goto(`/languages/notebook-${id}/study`)
  await page.locator('.study-option').nth(1).click()
  const cards = page.locator('.study-picker-grid article')
  await page.getByRole('button', { name: 'Learn', exact: true }).click()
  await expect(cards).toHaveCount(2)
  await page.getByRole('link', { name: '1 topic not started yet' }).click()
  await expect(page.locator('.notebook-entry-card')).toHaveCount(1)
  await expect(page.locator('.notebook-entry-card')).toContainText('Aggettivi')
  await page.goBack()
  await page.getByRole('searchbox').fill('Verb')
  await expect(cards).toHaveCount(1)
  await cards.getByRole('button', { name: /Verbi/ }).click()
  await finishLesson(page)
  await page.getByRole('button', { name: 'Back to topic practice' }).click()
  await page.getByRole('link', { name: 'Topic history' }).click()
  await expect(page.locator('.study-history-entry')).toHaveCount(1)
  await expect(page.locator('.study-history-entry')).toContainText('Verbi')
  await page.goto(`/languages/notebook-${id}/study/topics?mode=review`)
  await expect(cards).toHaveCount(0)
})
