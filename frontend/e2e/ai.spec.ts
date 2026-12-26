import { expect, test } from '@playwright/test'
import { accountMenu, createNotebook, inOtherTab, register, row } from './helpers'

test('the model chosen in Settings is kept and used for lessons', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await (await accountMenu(page)).getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.locator('.ai-sections button')).toHaveCount(3)
  await page.locator('.ai-sections button').nth(1).click()
  await expect(page.locator('.ai-primary code')).toHaveText('gemini-3.8-live')
  await page.locator('.ai-sections button').first().click()
  await expect(page.locator('.ai-primary code')).toHaveText('gemini-3.8-flash')

  await page.getByRole('button', { name: /^Choose a model/ }).click()
  await page.getByRole('button', { name: /gemini-3\.6-flash$/ }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved')).toBeVisible()
  await page.reload()
  await expect(page.locator('.ai-primary code')).toHaveText('gemini-3.6-flash')

  await page.locator('.ai-sections button').last().click()
  await expect(page.locator('.ai-primary code')).toHaveText('gemini-3.8-flash-lite-tts')
  await page.getByRole('button', { name: /^Choose a model/ }).click()
  await page.getByRole('button', { name: /gemini-3\.8-flash-tts$/ }).click()
  // The button is also disabled while saving, so wait for the server before reloading.
  const saved = page.waitForResponse((response) => response.request().method() === 'PUT')
  await page.getByRole('button', { name: 'Save' }).click()
  await saved
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
  await page.reload()
  await expect(page.locator('.ai-primary code')).toHaveText('gemini-3.6-flash')
  await page.locator('.ai-sections button').last().click()
  await expect(page.locator('.ai-primary code')).toHaveText('gemini-3.8-flash-tts')

  // The fake AI has no quota for this word on gemini-3.8-flash only.
  const word = await inOtherTab(page, 'POST', `/api/notebooks/${id}/words`, {
    term: 'quota',
    lexical_kind: 'word',
    part_of_speech: 'noun',
    level: 'A1',
    meanings: { tr: 'kota' },
    label_ids: [],
  })
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await expect(page.getByRole('button', { name: 'Start exercises' })).toBeVisible()
})

test('a word suggestion lets the learner pick the meaning and fills the form', async ({ page }) => {
  await register(page)
  await createNotebook(page, 'Italian', 'Turkish')
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[data-quick-add-first]').fill('arancia')
  await dialog.getByRole('button', { name: 'Get suggestions' }).click()

  const senses = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Which meaning did you want?' }) })
  await expect(senses.locator('.choice-card').filter({ hasText: 'Noun' })).toContainText('portakal')
  await senses.locator('.choice-card').filter({ hasText: 'Adjective' }).click()
  await senses.getByRole('button', { name: 'Use this meaning' }).click()
  await expect(senses).toBeHidden()

  await expect(dialog.locator('.entry-form-section input.input').nth(1)).toHaveValue('Turuncu')
  await expect(dialog.getByLabel('Pronunciation', { exact: true })).toHaveValue('/aˈrantʃa/')
  await expect(dialog.getByLabel('Word family')).toHaveValue(
    'aranciata: portakal gazozu\narancione: turuncu',
  )
  await dialog.locator('button[type=submit]').click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'arancia')).toContainText('Turuncu')
})

test('a misspelled word is asked about before its meaning is used', async ({ page }) => {
  await register(page)
  await createNotebook(page, 'Italian', 'Turkish')
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog').first()
  const term = dialog.locator('[data-quick-add-first]')
  const meaning = dialog.locator('.entry-form-section input.input').nth(1)
  await term.fill('arancya')
  const suggest = dialog.getByRole('button', { name: 'Get suggestions' })
  await suggest.click()
  const question = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Did you mean this?' }) })
  await expect(question.locator('del')).toHaveText('arancya')
  await expect(question.locator('ins')).toHaveText('arancia')
  await question.getByRole('button', { name: 'Keep what I wrote' }).click()
  await expect(question).toBeHidden()
  await expect(term).toHaveValue('arancya')
  await expect(meaning).toHaveValue('')

  await suggest.click()
  await question.locator('.choice-card').filter({ hasText: 'Noun' }).click()
  await question.locator('.modal-footer .btn-primary').click()
  await expect(term).toHaveValue('arancia')
  await expect(meaning).toHaveValue(/portakal/i)
})

test('a missing meaning is chosen among suggestions in the study screen', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await inOtherTab(page, 'POST', `/api/notebooks/${id}/words`, {
    term: 'arancia',
    lexical_kind: 'word',
    part_of_speech: 'noun',
    level: 'A1',
    meanings: { tr: 'geçici' },
    label_ids: [],
  })
  // The forms do not save a word without a meaning, so the server's refusal is played here.
  await page.route(
    '**/lessons',
    (route) =>
      route.fulfill({
        status: 422,
        json: { detail: { code: 'missing_meaning', message: 'missing' } },
      }),
    { times: 1 },
  )
  let suggestions = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/words/suggest')) suggestions++
  })
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await page.getByRole('button', { name: 'Add meaning' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('arancia')
  // It costs one of the day's AI calls, so it waits to be asked.
  expect(suggestions).toBe(0)
  await dialog.getByRole('button', { name: 'Get suggestions' }).click()
  await dialog.locator('.choice-card').filter({ hasText: 'Adjective' }).click()
  await expect(dialog.getByRole('textbox')).toHaveValue(/turuncu/i)
  await dialog.locator('.choice-card').filter({ hasText: 'Noun' }).click()
  await expect(dialog.getByRole('textbox')).toHaveValue('portakal')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Start exercises' })).toBeVisible()
  const saved = await inOtherTab(page, 'GET', `/api/notebooks/${id}/words/${word.id}`)
  expect(saved.meanings.tr).toBe('portakal')
  expect(suggestions).toBe(1)
})

test('a topic suggestion fills the empty description and level', async ({ page }) => {
  await register(page)
  await createNotebook(page, 'Italian', 'Turkish')
  await page.getByRole('link', { name: 'Topics' }).click()
  await expect(page.getByRole('heading', { name: 'My topics' })).toBeVisible()
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[name=title]').fill('Passato prossimo')
  await dialog.getByRole('button', { name: 'Get suggestions' }).click()
  await expect(dialog.locator('[name=description]')).toHaveValue(
    'Geçmişte biten olaylar için kullanılır.',
  )
  await dialog.locator('button[type=submit]').click()
  await expect(row(page, 'Passato prossimo')).toBeVisible()
  await expect(page.locator('.notebook-detail-panel')).toContainText('A2')
})

test('a misspelled topic title is corrected only when agreed', async ({ page }) => {
  await register(page)
  await createNotebook(page, 'Italian', 'Turkish')
  await page.getByRole('link', { name: 'Topics' }).click()
  await expect(page.getByRole('heading', { name: 'My topics' })).toBeVisible()
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog').first()
  await dialog.locator('[name=title]').fill('Pasato prossimo')
  await dialog.getByRole('button', { name: 'Get suggestions' }).click()
  const question = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('heading', { name: 'Did you mean this?' }) })
  await expect(question.locator('ins')).toHaveText('Passato prossimo')
  await question.locator('.modal-footer .btn-primary').click()
  await expect(dialog.locator('[name=title]')).toHaveValue('Passato prossimo')
  await expect(dialog.locator('[name=description]')).toHaveValue(/Geçmişte biten/)
})
