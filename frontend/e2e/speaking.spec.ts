import { expect, test, type Page } from '@playwright/test'
import { installVoiceHarness, voiceEvent, voiceSamples } from './voiceHarness'
import { createNotebook, inOtherTab, register, select } from './helpers'

// The microphone and the provider are played by the harness; the token and the transcript are the server's.

const status = (page: Page) => page.locator('.voice-status')

async function call(page: Page, id: number) {
  await page.goto(`/languages/notebook-${id}/study`)
  await page.locator('.study-option[href$="/study/speaking"]').click()
  await page.getByRole('button', { name: 'Go to conversation' }).click()
  await expect(page).toHaveURL(/\/study\/speaking\/-\d+$/)
  await page.locator('.voice-buttons .btn-primary').click()
  await expect(status(page)).toContainText('Listening')
}

const hear = (page: Page, text: string) =>
  voiceEvent(page, { inputTranscription: { text, finished: true } })

async function stored(page: Page, id: number) {
  const session = /speaking\/(-?\d+)/.exec(page.url())![1]
  const { state } = await inOtherTab(page, 'GET', `/api/notebooks/${id}/practice/${session}`)
  return state.messages.map((message: { text: string }) => message.text)
}

test('a conversation is transcribed, corrected, analysed and kept with its duration', async ({
  page,
}) => {
  await installVoiceHarness(page)
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await call(page, id)
  const config = await page.evaluate(() => {
    const w = window as unknown as {
      voiceConnections: {
        options: { model: string; config: { systemInstruction: { parts: { text: string }[] } } }
      }[]
    }
    return {
      model: w.voiceConnections[0].options.model,
      instruction: w.voiceConnections[0].options.config.systemInstruction.parts[0].text,
    }
  })
  expect(config.model).toBe('gemini-3.8-live')
  expect(config.instruction).toContain('"target":"Italian"')

  await voiceSamples(page, 0, 40)
  await voiceSamples(page, 0.06, 200)
  await hear(page, 'Ieri sono andato al male.')
  await voiceEvent(page, {
    outputTranscription: { text: 'Che bello!', finished: true },
    turnComplete: true,
  })
  await expect(page.locator('.voice-pending')).toHaveCount(0)
  await expect.poll(() => stored(page, id)).toEqual(['Ieri sono andato al male.', 'Che bello!'])

  await page.getByRole('button', { name: 'Mute microphone', exact: true }).click()
  await page.locator('.voice-edit').click()
  await page.getByRole('dialog').locator('textarea').fill('Ieri sono andato al mare.')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.chat-message.is-user')).toContainText('al mare.')

  await page.getByRole('button', { name: 'Analyze conversation' }).click()
  await expect(page.locator('.chat-review')).toContainText('Kısa ve anlaşılır bir sohbet.')
  await page.getByRole('button', { name: 'Finish conversation' }).click()
  await page.getByRole('dialog').getByRole('checkbox').check()
  await page.getByRole('dialog').locator('.btn-primary').click()
  await expect(page).toHaveURL(/\/speaking\/history$/)
  await expect(page.locator('.study-history-entry')).toContainText('Deniz günü')
  await expect(page.locator('.study-history-entry')).toContainText('You spoke for')
  const days: { practiced: number }[] = await inOtherTab(
    page,
    'GET',
    `/api/notebooks/${id}/stats/daily`,
  )
  expect(days.at(-1)?.practiced).toBe(1)

  await page.locator('.study-history-entry').click()
  await expect(page.locator('.voice-controls')).toHaveCount(0)
  await expect(page.locator('.chat-review')).toBeVisible()
})

test('a lost connection continues the same conversation with a new token', async ({ page }) => {
  await installVoiceHarness(page)
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const tokens: { token: string; has_history: boolean }[] = []
  page.on('response', async (response) => {
    if (response.url().endsWith('/live-token')) tokens.push(await response.json())
  })
  await call(page, id)
  await hear(page, 'Vado al mare domani.')
  await expect(page.locator('.voice-pending')).toHaveCount(0)
  await page.evaluate(() => {
    const w = window as unknown as {
      voiceConnections: { options: { callbacks: { onclose: () => void } } }[]
    }
    w.voiceConnections.at(-1)!.options.callbacks.onclose()
  })
  await expect.poll(() => tokens.length).toBe(2)
  await expect(status(page)).toContainText('Listening')
  expect(tokens.map((token) => token.has_history)).toEqual([false, true])
  expect(tokens[0].token).not.toBe(tokens[1].token)

  await page.getByRole('button', { name: 'Mute microphone', exact: true }).click()
  await select(page.locator('.chat-message.is-user [data-message-id]'), 'mare')
  await page.locator('.reading-selection-button').click()
  await expect(page.getByRole('dialog')).toContainText('deniz')
})

test('a sentence whose answer was lost is sent again and stored once', async ({ page }) => {
  await installVoiceHarness(page)
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await call(page, id)
  let lose = true
  await page.route('**/practice/*/actions', async (route) => {
    if (!lose) return route.continue()
    lose = false
    await route.fetch()
    await route.abort('failed')
  })
  await hear(page, 'Vado al mare.')
  const pending = page.locator('.voice-pending')
  await expect(pending).toContainText('1')
  await pending.getByRole('button').click()
  await expect(pending).toHaveCount(0)
  expect(await stored(page, id)).toEqual(['Vado al mare.'])
})

test('a chat continues as a live conversation', async ({ page }) => {
  await installVoiceHarness(page)
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await page.goto(`/languages/notebook-${id}/study/chat`)
  await page.getByRole('button', { name: 'Start chatting' }).click()
  await page.getByLabel('Your message').fill('Ieri sono andato al mare')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.chat-message').last()).toContainText('Con chi sei andato?')
  await page.getByText('Take this a little further').click()
  await page.getByRole('button', { name: 'Speaking' }).click()
  await page.getByRole('dialog').locator('.confirmation-accept').click()
  await expect(page).toHaveURL(/\/study\/speaking\/-\d+$/)
  await page.getByText('Ieri sono andato al mare').first().waitFor({ state: 'attached' })
})
