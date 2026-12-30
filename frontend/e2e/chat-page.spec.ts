import { openRecord } from './helpers'
import { en, expect, test } from './notebook'

test('chat keeps pending messages and the next draft, separates notes, reviews all messages and archives', async ({
  page,
  nb,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(`${nb.base}/study/chat`)
  await expect(page.locator('.studio-setup .reading-topic-choice')).toBeVisible()
  await expect(page.locator('.studio-setup .study-tabs')).toHaveCount(0)
  await page.getByRole('button', { name: en.studio.start.chat, exact: true }).click()
  await expect(page.locator('.chat-panel')).toBeVisible()
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let held = false
  await page.route('**/practice/*/actions', async (route) => {
    if (route.request().postDataJSON().action === 'message' && !held) {
      held = true
      await gate
    }
    await route.continue()
  })
  const editor = page.locator('#chat-composer')
  await editor.fill('Ieri ho andato al mare.')
  await editor.press('Enter')
  await expect(page.locator('.is-pending')).toContainText('Ieri ho andato')
  await expect(page.getByText(en.chat.responding, { exact: true })).toBeVisible()
  await editor.fill('My next draft must stay here.')
  await expect(editor).toBeEditable()
  release()
  await expect(page.locator('.chat-message.is-partner')).toContainText('Con chi sei andato?')
  await expect(editor).toHaveValue('My next draft must stay here.')
  await expect(page.locator('.chat-message.is-partner .chat-language-note')).toHaveCount(0)
  await page.locator('.chat-language-note > summary').click()
  await expect(page.locator('.chat-language-note')).toContainText('sono andato')
  await editor.press('Shift+Enter')
  await expect(editor).toHaveValue('My next draft must stay here.\n')
  await page.getByRole('button', { name: en.chat.analyze, exact: true }).click()
  await expect(page.locator('#chat-review-title')).toBeFocused()
  await expect(page.locator('.chat-stale')).toHaveCount(0)
  // The messages stay beside the notes about them.
  await page.getByRole('button', { name: en.chat.showMessage, exact: true }).click()
  await expect(page.locator('.chat-message.is-user').first()).toBeFocused()
  const toChat = page.getByRole('button', { name: en.studio.backTo.chat, exact: true })
  await toChat.click()
  await expect(editor).toHaveValue('My next draft must stay here.\n')
  await editor.fill('I enjoy the fresh air and quiet paths.')
  await editor.press('Enter')
  await expect(page.locator('.chat-message.is-partner')).toHaveCount(2)
  await page.getByRole('button', { name: en.studio.openReview, exact: true }).click()
  await expect(page.locator('.chat-stale')).toBeVisible()
  await toChat.click()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy()
  await editor.fill('This unsent draft is not part of my conversation.')
  await editor.evaluate((element) => element.scrollIntoView({ block: 'nearest' }))
  const composer = (await editor.boundingBox())!
  const navigation = (await page.locator('.desk-navigation').boundingBox())!
  expect(composer.y + composer.height).toBeLessThanOrEqual(navigation.y + 1)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('button', { name: en.chat.finish, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(en.chat.unsentHint)
  await page.getByRole('button', { name: en.chat.reviewBeforeFinish, exact: true }).click()
  await expect(page.locator('#chat-review-title')).toBeVisible()
  await expect(page.locator('.chat-stale')).toHaveCount(0)
  const sid = Number(page.url().split('/').at(-1))
  const before = await nb.get(`${nb.api}/practice/${sid}`)
  expect(before.state.feedback.message_count).toBe(2)
  await page.getByRole('button', { name: en.chat.finish, exact: true }).click()
  await page.getByRole('button', { name: en.reading.history.finishAction, exact: true }).click()
  await expect(page).toHaveURL(/\/chat\/history$/)
  const history = (await nb.get(`${nb.api}/practice/history-page?mode=chat`)).items
  const archive = history.find((x: { title: string }) => x.title === 'Deniz günü')
  expect(archive).toBeTruthy()
  expect(archive.message_count).toBe(4)
  const row = page.locator('.study-history-entry').filter({ hasText: 'Deniz günü' })
  await expect(row.locator('.study-history-meta')).toContainText(
    en.practiceArchive.messageCount_other.replace('{{count}}', '4'),
  )
  await openRecord(page)
  await expect(page.locator('.chat-review')).toBeVisible()
  await toChat.click()
  await expect(page.locator('#chat-composer')).toHaveCount(0)
  await expect(page.locator('.chat-message')).toHaveCount(4)
})

test('chat retries the same message once and looks up a selected expression through the notebook flow', async ({
  page,
  nb,
}) => {
  await page.goto(`${nb.base}/study/chat`)
  await page.getByRole('button', { name: en.studio.start.chat, exact: true }).click()
  const ids: string[] = []
  await page.route('**/practice/*/actions', async (route) => {
    const body = route.request().postDataJSON()
    if (body.action === 'message') {
      ids.push(body.request_id)
      if (ids.length === 1) {
        await route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
        return
      }
    }
    await route.continue()
  })
  await page.locator('#chat-composer').fill('I enjoy reading books.')
  await page.locator('#chat-composer').dispatchEvent('compositionstart')
  await page.locator('#chat-composer').press('Enter')
  await expect(page.locator('.is-pending')).toHaveCount(0)
  await page.locator('#chat-composer').dispatchEvent('compositionend')
  await page.locator('#chat-composer').fill('I enjoy reading books.')
  await page.locator('#chat-composer').press('Enter')
  await expect(page.locator('.is-pending')).toContainText(en.chat.failed)
  await page
    .locator('.chat-send-error')
    .getByRole('button', { name: en.insights.retry, exact: true })
    .click()
  await expect(page.locator('.chat-message.is-partner')).toHaveCount(1)
  expect(ids).toHaveLength(2)
  expect(ids[0]).toBe(ids[1])
  await expect(page.locator('.chat-message.is-user')).toHaveCount(1)
  const candidate = {
    explanation: 'Bu bağlamda ilgi çekici anlamında.',
    kind: 'word',
    reliable: true,
    term: 'bello',
    meaning: 'İlgi çekici',
    description: '',
    example: 'Che bello il mare!',
    translation: 'Bu kulağa ilgi çekici geliyor!',
    level: 'A2',
    part_of_speech: 'adjective',
    token: 'synthetic-token',
    existing_id: null,
  }
  let bound = false,
    saved = false
  await page.route('**/practice/*/explain', async (route) => {
    const body = route.request().postDataJSON()
    bound = !!body.message_id && body.selection === 'bello' && body.end > body.start
    await route.fulfill({ json: candidate })
  })
  await page.route('**/reading/prepare', (route) => route.fulfill({ json: candidate }))
  await page.route('**/reading/save', async (route) => {
    saved = true
    await route.fulfill({
      json: { saved: [{ kind: 'word', id: 123 }], added: { words: 1, topics: 0 } },
    })
  })
  await page.locator('#chat-composer').fill('Keep my next draft.')
  await page.locator('.chat-message.is-partner [data-message-id]').evaluate((el) => {
    const text = el.firstChild!,
      start = text.textContent!.indexOf('bello'),
      range = document.createRange()
    range.setStart(text, start)
    range.setEnd(text, start + 'bello'.length)
    const selection = window.getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
  })
  await page.getByRole('button', { name: en.reading.explain, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(candidate.explanation)
  expect(bound).toBeTruthy()
  await page.getByRole('button', { name: en.reading.collect, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('bello')
  await page
    .getByRole('button', {
      name: en.reading.addCollected_one.replace('{{count}}', '1'),
      exact: true,
    })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(saved).toBeTruthy()
  await expect(page.locator('#chat-composer')).toHaveValue('Keep my next draft.')
})
