import { expect, test } from '@playwright/test'
import { createNotebook, inOtherTab, register, row } from './helpers'

test('the model chosen in Settings is kept and used for lessons', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await page.getByRole('link', { name: 'Settings' }).click()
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
  await expect(senses.getByRole('button', { name: /Noun/ })).toContainText('portakal')
  await senses.getByRole('button', { name: /Adjective/ }).click()
  await expect(senses).toBeHidden()

  await expect(dialog.locator('.entry-form-section input.input').nth(1)).toHaveValue('Turuncu')
  await expect(dialog.getByLabel('Pronunciation', { exact: true })).toHaveValue('/aˈrantʃa/')
  await expect(dialog.getByLabel('Word family')).toHaveValue(
    'aranciata: portakal gazozu\narancione: turuncu',
  )
  await dialog.locator('button[type=submit][value=add]').click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'arancia')).toContainText('Turuncu')
})

test('a topic suggestion fills the empty description and level', async ({ page }) => {
  await register(page)
  await createNotebook(page, 'Italian', 'Turkish')
  await page.getByRole('link', { name: 'Topics' }).click()
  await expect(page.getByRole('heading', { name: 'My topics' })).toBeVisible()
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[name=title]').fill('Passato prossimo')
  await dialog.getByRole('button', { name: 'Fill with AI' }).click()
  await expect(dialog.locator('[name=description]')).toHaveValue(
    'Geçmişte biten olaylar için kullanılır.',
  )
  await dialog.locator('button[type=submit][value=add]').click()
  await expect(row(page, 'Passato prossimo')).toBeVisible()
  await expect(page.locator('.notebook-detail-panel')).toContainText('A2')
})
