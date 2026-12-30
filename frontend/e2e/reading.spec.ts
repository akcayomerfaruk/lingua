import { expect, test, type Page } from '@playwright/test'
import { createNotebook, inOtherTab, openRecord, register, row, select } from './helpers'

// The test server writes "Una giornata al mare", which starts with "Marco va al mare con sua sorella.".
// Every question's right option is "Marco"; "mare" and "gatto" can be explained as words.

async function startReading(page: Page, id: number) {
  await page.goto(`/languages/notebook-${id}/study`)
  await expect(page.locator('.study-option')).toHaveCount(9)
  await page.locator('.study-option[href$="/study/reading"]').click()
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.getByRole('heading', { name: 'Una giornata al mare' })).toBeVisible()
}

test('a reading is kept, checked question by question and counted as practice', async ({
  page,
}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await startReading(page, id)

  const questions = page.locator('.reading-question')
  await expect(questions).toHaveCount(4)
  for (let index = 0; index < 4; index++) {
    const option = index === 0 ? 'Luca' : 'Marco'
    await questions.nth(index).getByText(option, { exact: true }).click()
  }
  await page.getByRole('button', { name: 'Check answers' }).click()
  await expect(page.locator('.reading-question-feedback')).toHaveCount(4)
  await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')

  const days: { practiced: number }[] = await inOtherTab(
    page,
    'GET',
    `/api/notebooks/${id}/stats/daily`,
  )
  expect(days.at(-1)?.practiced).toBe(1)
  await page.locator('.desk-nav-item[href$="/stats"]').click()
  await expect(page.locator('.insights-day .timeline')).toContainText('Reading')

  await page.goto(`/languages/notebook-${id}/study/reading/history`)
  await expect(page.locator('.history-record')).toContainText('Una giornata al mare')
  await openRecord(page)
  await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')
})

test('a word selected in the text is explained, collected and saved to the notebook', async ({
  page,
}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await startReading(page, id)

  await select(page.locator('.reading-passage'), 'mare')
  await page.locator('.reading-selection-button').click()
  const explanation = page.getByRole('dialog')
  await expect(explanation).toContainText('deniz')
  await expect(explanation.getByText('What do you think it means?')).toHaveCount(0)
  await expect(explanation).toContainText('Marco va al mare con sua sorella.')
  await explanation.getByRole('button', { name: 'Collect', exact: true }).click()
  await expect(explanation).toBeHidden()
  await expect(page.locator('.operation-notification-card')).toHaveText('Collected')

  await page.getByRole('button', { name: 'Collected 1' }).click()
  const collection = page.getByRole('dialog')
  await expect(collection).toContainText('mare')
  await collection.getByRole('button', { name: 'Add 1 entry to notebook' }).click()
  await expect(collection).toBeHidden()

  await page.locator('.desk-nav-item[href$="/words"]').click()
  await expect(row(page, 'mare')).toContainText('deniz')
})

test('only the chosen entries are added, and leaving asks about the others', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await startReading(page, id)
  const collect = async (text: string) => {
    await select(page.locator('.reading-passage'), text)
    await page.locator('.reading-selection-button').click()
    const show = page.getByRole('button', { name: 'Show it directly' })
    const add = page.getByRole('dialog').getByRole('button', { name: 'Collect', exact: true })
    await expect(show.or(add)).toBeVisible()
    if (await show.isVisible()) await show.click()
    await add.click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await collect('mare')
  await collect('sorella')
  await page.getByRole('button', { name: 'Collected 2' }).click()
  const list = page.getByRole('dialog')
  await list.getByRole('button', { name: 'Edit sorella' }).click()
  await list.locator('textarea').first().fill('abla')
  await list.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(list).toContainText('abla')
  await list.getByRole('checkbox', { name: /mare/ }).uncheck()
  await list.getByRole('button', { name: 'Later' }).click()

  await page.locator('.desk-nav-item[href$="/words"]').click()
  await expect(list).toContainText('sorella')
  await page.keyboard.press('Escape')
  await expect(page.locator('.reading-passage')).toBeVisible()
  await page.locator('.desk-nav-item[href$="/words"]').click()
  await list.getByRole('button', { name: 'Add 1 entry to notebook' }).click()
  await expect(row(page, 'sorella')).toContainText('abla')
  await expect(row(page, 'mare')).toHaveCount(0)
})

test('the meaning of a word can be guessed before it is shown', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await startReading(page, id)
  const explanation = page.getByRole('dialog')
  const check = explanation.getByRole('button', { name: 'Check answer' })
  for (const [guess, answer] of [
    ['komşu', 'Your guess: komşu'],
    ['kız kardeş', 'You guessed right.'],
  ]) {
    await select(page.locator('.reading-passage'), 'sorella')
    await page.locator('.reading-selection-button').click()
    await expect(explanation.locator('.explanation-guess button')).toHaveCount(3)
    await expect(explanation.locator('.entry-meaning')).toHaveCount(0)
    await expect(check).toBeDisabled()
    await explanation.getByRole('button', { name: guess, exact: true }).click()
    await check.click()
    await expect(explanation.locator('.explanation-answer')).toContainText(answer)
    await expect(explanation.locator('.entry-meaning')).toHaveText('kız kardeş')
    await page.keyboard.press('Escape')
    await expect(explanation).toBeHidden()
  }
})

test('a word selected in a lesson sentence that is already in the notebook says so', async ({
  page,
}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await inOtherTab(page, 'POST', `/api/notebooks/${id}/words`, {
    term: 'gatto',
    lexical_kind: 'word',
    part_of_speech: 'noun',
    level: 'A1',
    meanings: { tr: 'kedi' },
    label_ids: [],
  })
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await expect(page.getByRole('button', { name: 'Start exercises' })).toBeVisible()

  await select(page.locator('[data-lesson-sentence]').first(), 'gatto')
  await page.locator('.reading-selection-button').click()
  const explanation = page.getByRole('dialog')
  await expect(explanation).toContainText('kedi')
  await expect(explanation).toContainText('This word and meaning are already in your notebook.')
  await expect(explanation.getByRole('button', { name: 'Add to collection' })).toHaveCount(0)
})
