import { expect, test, type Page } from '@playwright/test'
import { createNotebook, inOtherTab, openRecord, register, row, select } from './helpers'

// The test server finds one mistake, "ho andato", and always answers "Che bello il mare! Con chi sei andato?".

const TEXT = 'Ieri ho andato al mare con mia sorella e abbiamo mangiato un gelato.'

async function start(page: Page, id: number, area: 'writing' | 'chat') {
  await page.goto(`/languages/notebook-${id}/study`)
  await page.locator(`.study-option[href$="/study/${area}"]`).click()
  await page
    .getByRole('button', { name: area === 'writing' ? 'Start writing' : 'Start chatting' })
    .click()
  await expect(page).toHaveURL(new RegExp(`/study/${area}/-\\d+$`))
}

async function practiced(page: Page, id: number) {
  const days: { practiced: number }[] = await inOtherTab(
    page,
    'GET',
    `/api/notebooks/${id}/stats/daily`,
  )
  return days.at(-1)?.practiced
}

async function say(page: Page, text: string) {
  await page.getByLabel('Your message').fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.chat-message.is-user').last()).toContainText(text)
  await expect(page.locator('.chat-message').last()).toContainText('Con chi sei andato?')
}

test('a writing gets a task and feedback, and is kept in the history', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await start(page, id, 'writing')
  await expect(page.getByRole('heading', { name: 'Una giornata speciale' })).toBeVisible()

  await page.getByLabel('Your writing').fill(TEXT)
  await page.getByRole('button', { name: 'Get feedback' }).click()
  const review = page.locator('.writing-review')
  await expect(review).toContainText('Task requirements met')
  await expect(review.locator('.writing-corrections')).toContainText('sono andato')
  await review.getByText('Review task requirements').click()
  await expect(review).toContainText('13 words · Target 10–40')
  await page.getByRole('button', { name: 'Continue in another practice' }).click()
  await expect(page.getByRole('dialog').getByRole('radio')).toHaveCount(2)
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'Finish this session' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Add to history' }).check()
  await dialog.getByRole('button', { name: 'Finish', exact: true }).click()
  await expect(page).toHaveURL(/\/study\/writing\/history$/)
  await expect(page.locator('.study-history-entry')).toContainText('13 words')
  expect(await practiced(page, id)).toBe(1)

  await openRecord(page)
  // A reviewed text opens on its review: the text on the left page, the notes on the right one.
  await expect(page.locator('.book-side')).toContainText(TEXT)
  await expect(review).toContainText('Task requirements met')
  await page.getByRole('button', { name: 'Back to your text' }).click()
  await expect(page.getByRole('textbox', { name: 'Your writing' })).toHaveValue(TEXT)
  await expect(page.getByRole('textbox', { name: 'Your writing' })).toBeDisabled()
  await page.goBack()
  await page.locator('.study-history-delete').click()
  await page.getByRole('dialog').locator('.confirmation-accept').click()
  await expect(page.locator('.study-history-entry')).toHaveCount(0)
})

test('a chat answers with notes, is analysed and finished without keeping it', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await start(page, id, 'chat')
  await say(page, 'Ieri ho andato al mare')
  await page.getByText('Language notes (1)').click()
  await expect(page.locator('.chat-message.is-user')).toContainText('Andare essere ile çekilir.')

  await page.getByRole('button', { name: 'Analyze conversation' }).click()
  await expect(page.locator('.chat-review')).toContainText('Kısa ve anlaşılır bir sohbet.')
  await page.getByRole('button', { name: 'Back to the chat' }).click()
  await say(page, 'Con mia sorella')
  await page.getByRole('button', { name: 'Open review' }).click()
  await expect(page.locator('.chat-review')).toContainText(
    'New messages are not included in this review.',
  )
  await page.getByRole('button', { name: 'Continue in another practice' }).click()
  await expect(page.getByRole('radio', { name: 'Speaking' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'Finish conversation' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Finish without a new review' })
    .click()
  await expect(page).toHaveURL(/\/study$/)
  expect(await practiced(page, id)).toBe(1)
  await page.goto(`/languages/notebook-${id}/study/chat/history`)
  await expect(page.locator('.notebook-message')).toBeVisible()
})

test('a word of a message is collected into the notebook', async ({ page }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await start(page, id, 'chat')
  await say(page, 'Vado al mare domani')

  await select(page.locator('.chat-message.is-user [data-message-id]'), 'mare')
  await page.locator('.reading-selection-button').click()
  const explanation = page.getByRole('dialog')
  await expect(explanation).toContainText('deniz')
  await explanation.locator('.btn-primary').click()
  const collection = page.getByRole('dialog').filter({ hasText: 'Save to notebook' })
  await collection.getByRole('button', { name: 'Save to notebook' }).click()
  await expect(collection).toBeHidden()

  await page.locator('.desk-nav-item[href$="/words"]').click()
  await page.getByRole('dialog').locator('.confirmation-accept').click()
  await expect(row(page, 'mare')).toContainText('deniz')
})

test('leaving or closing a practice deletes it on the server', async ({ page, context }) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const status = async (session: string) =>
    (await context.request.get(`/api/notebooks/${id}/practice/${session}`)).status()
  const session = () => /chat\/(-\d+)/.exec(page.url())![1]

  await start(page, id, 'chat')
  await say(page, 'Ciao a tutti')
  const left = session()
  expect(await status(left)).toBe(200)
  await page.locator('.desk-nav-item[href$="/words"]').click()
  await page.getByRole('dialog').locator('.confirmation-accept').click()
  await expect.poll(() => status(left)).toBe(404)

  await start(page, id, 'chat')
  await say(page, 'Ciao di nuovo')
  const closed = session()
  page.on('dialog', (dialog) => void dialog.accept())
  const other = await context.newPage()
  await page.close({ runBeforeUnload: true })
  await expect.poll(() => status(closed)).toBe(404)
  await other.close()
  expect(
    await context.request
      .get(`/api/notebooks/${id}/practice/history-page`)
      .then((answer) => answer.json()),
  ).toMatchObject({ total: 0 })
})
