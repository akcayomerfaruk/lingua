import { expect, test, type Locator, type Page } from '@playwright/test'
import { createNotebook, inOtherTab, register, row } from './helpers'

// The test server writes "Una giornata al mare", which starts with "Marco va al mare con sua sorella.".
// Every question's right option is "Marco"; "mare" and "gatto" can be explained as words.

/** Selects the first occurrence of the text inside the element, the way a mouse would. */
async function select(container: Locator, text: string) {
  await container.evaluate((element, wanted) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(wanted)
      if (at < 0) continue
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + wanted.length)
      window.getSelection()!.removeAllRanges()
      window.getSelection()!.addRange(range)
      return
    }
    throw new Error(`"${wanted}" is not on the page`)
  }, text)
}

async function startReading(page: Page, id: number) {
  await page.goto(`/languages/notebook-${id}/study`)
  await expect(page.locator('.study-option')).toHaveCount(3)
  await page.locator('.study-option[href$="/study/reading"]').click()
  await page.getByRole('button', {name: 'Start reading'}).click()
  await expect(page.getByRole('heading', {name: 'Una giornata al mare'})).toBeVisible()
}

test('a reading is kept, checked question by question and counted as practice', async ({page}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await startReading(page, id)

  await page.getByRole('button', {name: 'Show questions'}).click()
  const questions = page.locator('.reading-question')
  await expect(questions).toHaveCount(4)
  for (let index = 0; index < 4; index++) {
    const question = questions.nth(index)
    await question.getByText(index === 0 ? 'Luca' : 'Marco', {exact: true}).click()
    await question.getByRole('button', {name: 'Check answer'}).click()
    await expect(question.locator('.reading-question-feedback')).toBeVisible()
  }
  await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')

  const days: {practiced: number}[] = await inOtherTab(page, 'GET', `/api/notebooks/${id}/stats/daily`)
  expect(days.at(-1)?.practiced).toBe(1)
  await page.locator('.desk-nav-item[href$="/stats"]').click()
  await expect(page.locator('.insights-day-totals')).toContainText('1 Other practice')

  await page.goto(`/languages/notebook-${id}/study/reading/history`)
  await page.getByRole('link', {name: /Una giornata al mare/}).click()
  await page.getByRole('button', {name: 'Show questions'}).click()
  await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')
})

test('a word selected in the text is explained, collected and saved to the notebook', async ({page}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await startReading(page, id)

  await select(page.locator('.reading-passage'), 'mare')
  await page.locator('.reading-selection-button').click()
  const explanation = page.getByRole('dialog')
  await expect(explanation).toContainText('deniz')
  await expect(explanation).toContainText('Marco va al mare con sua sorella.')
  await explanation.getByRole('button', {name: 'Collect', exact: true}).click()
  await expect(explanation).toBeHidden()

  await page.getByRole('button', {name: /Review entries/}).click()
  const collection = page.getByRole('dialog')
  await expect(collection).toContainText('mare')
  await collection.getByRole('button', {name: 'Save to notebook'}).click()
  await expect(collection).toBeHidden()

  await page.locator('.desk-nav-item[href$="/words"]').click()
  await expect(row(page, 'mare')).toContainText('deniz')
})

test('a word selected in a lesson sentence that is already in the notebook says so', async ({page}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const word = await inOtherTab(page, 'POST', `/api/notebooks/${id}/words`,
    {term: 'gatto', lexical_kind: 'word', part_of_speech: 'noun', level: 'A1', meanings: {tr: 'kedi'}, label_ids: []})
  await page.goto(`/languages/notebook-${id}/study/vocabulary?mode=learn&word=${word.id}`)
  await expect(page.getByRole('button', {name: 'Start exercises'})).toBeVisible()

  await select(page.locator('[data-lesson-sentence]').first(), 'gatto')
  await page.locator('.reading-selection-button').click()
  const explanation = page.getByRole('dialog')
  await expect(explanation).toContainText('kedi')
  await expect(explanation).toContainText('This word and meaning are already in your notebook.')
  await expect(explanation.getByRole('button', {name: 'Add to collection'})).toHaveCount(0)
})
