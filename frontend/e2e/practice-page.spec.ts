import { carryTo, openRecord } from './helpers'
import { en, expect, test, keepRecord } from './notebook'

// What writing, chat, speaking, shadowing and pronunciation have in common, and the writing page.

test('lost completion response can be retried without a second event or blank session', async ({
  page,
  nb,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const before = await nb.get(`${nb.api}/stats/daily`)
  let lost = false
  await page.route('**/practice/*/actions', async (route) => {
    if (route.request().postDataJSON().action === 'finish' && !lost) {
      lost = true
      const response = await route.fetch()
      expect(response.ok()).toBeTruthy()
      await route.abort('failed')
    } else await route.continue()
  })
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  // A page left empty is not counted as practice.
  await page.locator('.studio-editor').fill('Ieri sono andata al mare.')
  const finish = page.getByRole('button', { name: en.studio.finish, exact: true })
  await finish.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await finish.click()
  await expect(page).toHaveURL(/\/study\/writing\/history$/)
  await expect(page.locator('.study-history-entry')).toHaveCount(1)
  const after = await nb.get(`${nb.api}/stats/daily`)
  expect(after.at(-1).practiced).toBe(before.at(-1).practiced + 1)
  expect(errors).toEqual([])
})

test('each independent practice has a history and reopens its original content', async ({
  page,
  nb,
}) => {
  for (const mode of ['writing', 'chat', 'speaking', 'shadowing', 'pronunciation'] as const) {
    const base = `${nb.base}/study/${mode}`
    const title = en.practiceArchive.title.replace('{{mode}}', en.studio.modes[mode])
    const source = `A short reference for ${mode}.`
    await page.goto(base)
    await page.getByRole('link', { name: title, exact: true }).click()
    await expect(
      page.getByRole('heading', { name: en.practiceArchive.empty, exact: true }),
    ).toBeVisible()
    const temporary = mode === 'shadowing' || mode === 'pronunciation'
    await expect(page.locator('.message-book')).toContainText(
      temporary ? en.practiceArchive.emptyHint : en.practiceArchive.savedHint,
    )
    await expect(page.locator('.message-book').getByRole('link')).toHaveCount(0)
    await page.getByRole('link', { name: en.common.back, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${base}$`))
    if (temporary) {
      await page.getByRole('button', { name: en.studio.input.own, exact: false }).click()
      await page.locator('textarea').first().fill(source)
    } else {
      await expect(page.locator('.study-tabs, .reading-own-text')).toHaveCount(0)
      if (mode !== 'writing') {
        await page.getByRole('button', { name: en.reading.topicCustom, exact: true }).click()
        await page.getByRole('textbox', { name: en.reading.topic, exact: true }).fill(source)
      }
    }
    await page
      .getByRole('button', {
        name: en.studio.start[mode as keyof typeof en.studio.start],
        exact: true,
      })
      .click()
    const editor = page.locator('textarea.studio-editor')
    const latest = 'My final draft with an unsaved change.'
    if (mode === 'writing') {
      await expect(editor).toHaveValue('')
      await editor.fill(latest)
    }
    const archivedTitle = mode === 'writing' ? 'Una giornata speciale' : source
    await expect(page.locator('.session-notice')).toHaveCount(temporary ? 1 : 0)
    if (mode === 'chat') {
      await page.locator('#chat-composer').fill('Ciao, come stai oggi?')
      await page.locator('.chat-send').click()
      await expect(page.locator('.chat-message.is-partner')).toHaveCount(1)
    }
    if (mode === 'speaking') {
      // The microphone is played elsewhere; an untouched conversation is not kept.
      await page.getByRole('button', { name: en.speaking.finish, exact: true }).click()
      await expect(page).toHaveURL(new RegExp(`${nb.base}/study$`))
      expect((await nb.get(`${nb.api}/practice/history-page?mode=speaking`)).total).toBe(0)
      continue
    }
    await page
      .getByRole('button', {
        name: mode === 'chat' ? en.chat.finish : en.studio.finish,
        exact: true,
      })
      .click()
    const dialog = page.getByRole('dialog')
    if (temporary) {
      const keep = keepRecord(page)
      await expect(keep).not.toBeChecked()
      await keep.check()
      await dialog
        .getByRole('button', { name: en.reading.history.finishAction, exact: true })
        .click()
    }
    if (mode === 'chat') {
      await expect(dialog.getByRole('radio')).toHaveCount(0)
      await dialog.getByRole('button', { name: en.chat.skipReview, exact: true }).click()
    }
    await expect(page).toHaveURL(`${page.url().split('/languages')[0]}${base}/history`)
    await expect(page.locator('.study-page-heading').getByRole('link')).toHaveCount(0)
    const row = page.locator('.study-history-entry').filter({ hasText: archivedTitle })
    await expect(row).toHaveAttribute('aria-pressed', 'true')
    if (mode === 'writing' || mode === 'shadowing' || mode === 'pronunciation') {
      const wordCount = (mode === 'writing' ? latest : source).split(' ').length
      await expect(row.locator('.study-history-meta')).toContainText(
        en.reading.wordCount.replace('{{count}}', String(wordCount)),
      )
    }
    await openRecord(page)
    await expect(page.getByRole('heading', { name: archivedTitle, exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('link', { name: en.common.back, exact: true })).toHaveAttribute(
      'href',
      `${base}/history`,
    )
    if (mode === 'writing') await expect(editor).toHaveValue(latest)
    expect(Number(page.url().split('/').at(-1))).toBeGreaterThan(0)
  }
})

test('preparation drafts warn on exit and keep text when leaving is cancelled', async ({
  page,
  nb,
}) => {
  for (const mode of [
    'writing',
    'chat',
    'speaking',
    'listening',
    'reading',
    'shadowing',
    'pronunciation',
  ]) {
    await page.goto(`${nb.base}/study/${mode}`)
    const topicOnly = ['writing', 'chat', 'speaking'].includes(mode)
    const option = topicOnly ? en.reading.topicCustom : en.studio.input.own
    await page.getByRole('button', { name: option, exact: topicOnly }).click()
    const text = topicOnly
      ? page.getByRole('textbox', { name: en.reading.topic, exact: true })
      : page.locator('textarea').first()
    await text.fill('Draft that must not disappear silently.')
    await page
      .locator('.desk-navigation')
      .getByRole('link', { name: en.nav.stats, exact: true })
      .click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog
      .getByRole('button', {
        name: mode === 'reading' ? en.reading.return : en.library.wordKeepEditing,
        exact: true,
      })
      .click()
    await expect(text).toHaveValue('Draft that must not disappear silently.')
    const unloadPrevented = await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    })
    expect(unloadPrevented).toBeTruthy()
    await page
      .locator('.desk-navigation')
      .getByRole('link', { name: en.nav.stats, exact: true })
      .click()
    await dialog
      .getByRole('button', {
        name: mode === 'reading' ? en.reading.discardExit : en.library.wordDiscard,
        exact: true,
      })
      .click()
    await expect(page.locator('.insights')).toBeVisible()
  }
})

test('a practice that starts after its page was left opens nothing and leaves no record', async ({
  page,
  nb,
}) => {
  let release!: () => void
  let created!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  const ready = new Promise<void>((resolve) => (created = resolve))
  await page.route(`${nb.api}/practice`, async (route) => {
    const response = await route.fetch()
    created()
    await held
    await route.fulfill({ response })
  })
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await ready
  await page
    .locator('.desk-navigation')
    .getByRole('link', { name: en.nav.stats, exact: true })
    .click()
  await expect(page.locator('.insights')).toBeVisible()
  const answered = page.waitForResponse(`**${nb.api}/practice`)
  release()
  await answered
  await expect(page).toHaveURL(/\/stats$/)
  expect((await nb.get(`${nb.api}/practice/history-page`)).total).toBe(0)
})

test('a writing goes on where it was left', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  const editor = page.locator('.studio-editor')
  await editor.fill('Ieri sono andata')
  await expect(page.locator('.writing-status')).toContainText(en.studio.settingsSaved)
  // Left at once, before the pause that saves it.
  await editor.fill('Ieri sono andata al mare.')
  const saved = page.waitForResponse('**/practice/*/actions')
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page).toHaveURL(/\/study$/)
  await saved
  await page.goto(`${nb.base}/study/writing/history`)
  await expect(page.locator('.study-history-entry')).toContainText(en.studio.active)
  await expect(page.locator('.history-record')).toContainText('Ieri sono andata al mare.')
  const open = page.locator('.study-history-open').filter({ visible: true })
  await expect(open).toHaveText(en.practiceArchive.continue)
  await open.click()
  await expect(editor).toHaveValue('Ieri sono andata al mare.')
  await editor.fill('Ieri sono andata al mare con mia sorella.')
  await expect(page.locator('.writing-status')).toContainText(en.studio.settingsSaved)
  await page.reload()
  await expect(editor).toHaveValue('Ieri sono andata al mare con mia sorella.')
  await page.getByRole('button', { name: en.studio.finish, exact: true }).click()
  await expect(page).toHaveURL(/\/writing\/history$/)
  await expect(page.locator('.study-history-entry')).not.toContainText(en.studio.active)
  await expect(open).toHaveText(en.practiceArchive.reopen)
})

test('a text that could not be saved is not left by accident', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  const editor = page.locator('.studio-editor')
  await page.route('**/practice/*/actions', (route) => route.abort('failed'))
  await editor.fill('Ieri sono andata al mare.')
  await expect(page.locator('.writing-status')).toContainText(en.chat.draftLocal)
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(en.reliability.unsaved)
  await page.keyboard.press('Escape')
  await expect(editor).toHaveValue('Ieri sono andata al mare.')
  await page.unroute('**/practice/*/actions')
  await editor.fill('Ieri sono andata al mare!')
  await expect(page.locator('.writing-status')).toContainText(en.studio.settingsSaved)
})

test('a writing task that failed can be asked for again', async ({ page, nb }) => {
  let failing = true
  await page.route('**/practice/*/actions', (route) =>
    failing && route.request().postDataJSON().action === 'generate'
      ? route.fulfill({ status: 503, json: { detail: { code: 'invalid_response' } } })
      : route.continue(),
  )
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(en.studio.errors.invalid_response)
  failing = false
  await page
    .getByRole('alert')
    .getByRole('button', { name: en.insights.retry, exact: true })
    .click()
  await expect(page.locator('.writing-task-prompt')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.writing-task-prompt')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('manual word selection reaches later pages and preserves selections', async ({ page, nb }) => {
  await page.route('**/api/**/words?**', async (route) => {
    const url = new URL(route.request().url())
    const pageNumber = Number(url.searchParams.get('page'))
    const search = url.searchParams.get('search')
    const start = search ? 104 : (pageNumber - 1) * 25
    const count = search ? 1 : Math.min(25, 105 - start)
    await route.fulfill({
      json: {
        items: Array.from({ length: count }, (_, i) => ({
          id: start + i + 1,
          term: `Selection ${start + i}`,
          primary_meaning: 'Meaning',
          level: 'A1',
          labels: [],
        })),
        page: pageNumber,
        page_size: 25,
        total: search ? 1 : 105,
        total_pages: search ? 1 : 5,
      },
    })
  })
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.sources.notebook, exact: true }).click()
  const words = page.locator('.reading-source-card').first()
  await words.getByRole('button', { name: en.reading.options.manual, exact: true }).click()
  await words.getByRole('checkbox').first().check()
  // The chosen words stand beside the list, so choosing one does not push the list down.
  const chosen = (await words.locator('.reading-picked-chips').boundingBox())!
  const list = (await words.locator('.reading-pick-list').boundingBox())!
  expect(chosen.x + chosen.width).toBeLessThanOrEqual(list.x)
  for (let i = 0; i < 4; i++)
    await words.getByRole('button', { name: en.words.nextPage, exact: true }).click()
  await expect(words.locator('.reading-pick-list')).toContainText('Selection 104')
  await expect(words.locator('.reading-picked-chips')).toContainText('Selection 0')
  await words.getByRole('checkbox').last().check()
  await words.getByRole('searchbox').fill('104')
  await expect(words.locator('.reading-pick-list')).toContainText('Selection 104')
  await expect(words.getByRole('checkbox').last()).toBeChecked()
  await expect(words.locator('.reading-picked-chips')).toContainText('Selection 0')
})

test('writing, chat and speaking ask for the notebook like reading does', async ({ page, nb }) => {
  for (const mode of ['writing', 'chat', 'speaking'] as const) {
    await page.goto(`${nb.base}/study/${mode}`)
    const start = page.getByRole('button', { name: en.studio.start[mode], exact: true })
    await expect(start).toBeEnabled()
    await expect(page.locator('.studio-paper p')).toHaveCount(0)
    await page.getByRole('button', { name: en.studio.sources.notebook, exact: true }).click()
    const cards = page.locator('.reading-source-card')
    await expect(cards.locator('.reading-source-limit')).toHaveText([
      en.reading.autoWordsLimit.replace('{{count}}', '20'),
      en.reading.autoTopicsLimit.replace('{{count}}', '5'),
    ])
    await expect(start).toBeEnabled()
    await cards
      .getByRole('button', { name: en.reading.options.manual, exact: true })
      .first()
      .click()
    await expect(cards.first()).toContainText(en.reading.selectWord)
    await expect(start).toBeDisabled()
    for (const toggle of await cards.getByRole('switch').all()) await toggle.click()
    await expect(page.getByText(en.reading.enableSource, { exact: true })).toBeVisible()
    await expect(start).toBeDisabled()
  }
})

test('a writing task is awaited on its own page and can be given up', async ({ page, nb }) => {
  let release = () => {}
  let generated = 0
  await page.route('**/practice/*/actions', async (route) => {
    if (route.request().postDataJSON().action !== 'generate') return route.continue()
    generated++
    await new Promise<void>((resolve) => (release = resolve))
    await route.continue().catch(() => {})
  })
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.reading.topicCustom, exact: true }).click()
  await page.locator('#custom-topic').fill('A day in the mountains')
  const start = page.getByRole('button', { name: en.studio.start.writing, exact: true })
  await start.click()
  const waiting = page.locator('.preparing')
  await expect(waiting.getByRole('status')).toContainText(en.writingReview.preparing)
  await expect(page.locator('.studio-paper')).toHaveCount(0)
  await expect.poll(() => generated).toBe(1)
  await page.getByRole('button', { name: en.common.back, exact: true }).click()
  await expect(page.locator('#custom-topic')).toHaveValue('A day in the mountains')
  release()
  await expect(start).toBeEnabled()
  await expect(page).toHaveURL(/\/study\/writing$/)
  await start.click()
  await expect.poll(() => generated).toBe(2)
  release()
  await expect(page.locator('.writing-task-prompt')).toBeVisible()
})

test('a choice opens and closes its content by gliding', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await expect(page.locator('.reading-setup-footer')).toBeVisible()
  // Each motion is recorded with its first and last height, whatever the speed of the machine.
  await page.evaluate(() => {
    const heights = ((window as unknown as { heights: number[][] }).heights = [] as number[][])
    const animate = Element.prototype.animate
    Element.prototype.animate = function (keyframes, options) {
      if (Array.isArray(keyframes))
        heights.push(keyframes.map((frame) => Math.round(parseFloat(String(frame.height)))))
      return animate.call(this, keyframes, options)
    }
  })
  await page.getByRole('button', { name: en.reading.topicCustom, exact: true }).click()
  const field = page.locator('#custom-topic')
  await expect(field).toBeVisible()
  await expect
    .poll(() =>
      field.evaluate(
        (element) => element.closest('div[class]')!.parentElement!.getAnimations().length,
      ),
    )
    .toBe(0)
  await page.getByRole('button', { name: en.reading.topicAutomatic, exact: true }).click()
  await expect(field).toHaveCount(0)
  const heights = await page.evaluate(() => (window as unknown as { heights: number[][] }).heights)
  expect(heights).toHaveLength(2)
  const open = heights[0][1]
  expect(open).toBeGreaterThan(40)
  expect(heights).toEqual([
    [0, open],
    [open, 0],
  ])
})

test('failed carry shows retry and preserves the writing draft', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await page.locator('.studio-editor').fill('Keep this writing when switching fails.')
  await page.route(`${nb.api}/practice`, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
      : route.continue(),
  )
  await carryTo(page, en.studio.modes.chat)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.studio-editor')).toHaveValue(
    'Keep this writing when switching fails.',
  )
  await expect(page.getByRole('button', { name: en.insights.retry, exact: true })).toBeVisible()
  await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
})

test('retrying a failed review keeps text written after the failure', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await page.locator('.studio-editor').fill('The first version of this text.')
  const drafts: string[] = []
  await page.route('**/practice/*/actions', (route) => {
    const body = route.request().postDataJSON()
    if (body.action === 'draft') drafts.push(body.text)
    return body.action === 'evaluate'
      ? route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
      : route.continue()
  })
  await page.getByRole('button', { name: en.studio.evaluate, exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.locator('.studio-editor').fill('A newer version of this text.')
  await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect.poll(() => drafts.at(-1)).toBe('A newer version of this text.')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(drafts.at(-1)).toBe('A newer version of this text.')
})

test('writing renders evidence and derived task status instead of contradictory summary', async ({
  page,
  nb,
}) => {
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await page.locator('.studio-editor').fill('My sister uses a wheelchair.')
  await page.route('**/practice/*/actions', async (route) => {
    if (route.request().postDataJSON().action !== 'evaluate') {
      await route.continue()
      return
    }
    const session = await (
      await page.request.get(route.request().url().replace('/actions', ''))
    ).json()
    session.state.feedback = {
      summary: 'Everything is complete!',
      strengths: [],
      improvements: [],
      revision: '',
      task_status: 'incomplete',
      requirements: [
        {
          requirement: 'Ask about wheelchair access',
          status: 'missing',
          evidence: 'My sister uses a wheelchair.',
          explanation: 'A statement is not a question about access.',
        },
      ],
    }
    session.state.assignment = {
      title: 'Museum letter',
      prompt: 'Write a letter.',
      requirements: ['Ask about wheelchair access', 'Write 80–120 words'],
    }
    session.state.versions = [{ text: session.state.draft, feedback: session.state.feedback }]
    session.state.feedback.revision_needs_review = true
    await route.fulfill({ json: session })
  })
  await page.getByRole('button', { name: en.studio.evaluate, exact: true }).click()
  await expect(page.locator('.writing-task-status')).toHaveText(en.writingReview.incomplete)
  await page.locator('.writing-requirement-details > summary').click()
  await expect(page.locator('.writing-requirement-details .writing-requirement')).toContainText(
    en.writingReview.missing,
  )
  await expect(page.locator('.writing-requirement-details blockquote')).toHaveText(
    'My sister uses a wheelchair.',
  )
  await expect(page.locator('.studio-feedback')).not.toContainText('Everything is complete!')
  await expect(page.getByText(en.writingReview.revisionWarning)).toBeVisible()
  await expect(page.getByText(en.writingReview.stale)).toHaveCount(0)
  await page.getByRole('button', { name: en.studio.backTo.writing, exact: true }).click()
  await expect(page.locator('.writing-requirements')).toContainText('Write 80–120 words')
  await page.locator('.studio-editor').fill('I would like information about wheelchair access.')
  await expect(page.getByText(en.writingReview.stale)).toBeVisible()
  await page.getByRole('button', { name: en.studio.evaluate, exact: true }).click()
  await expect(page.getByText(en.writingReview.stale)).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('writing requirements are visible before the first evaluation', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await expect(page.locator('.study-tabs, .reading-own-text')).toHaveCount(0)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  const draft = page.locator('textarea.studio-editor')
  await expect(draft).toHaveValue('')
  await draft.fill('Long draft line\n'.repeat(35))
  // Nothing written is out of reach, whether the page grows or the text scrolls.
  await expect
    .poll(() =>
      draft.evaluate((element) => {
        element.scrollTop = element.scrollHeight
        return element.scrollHeight - element.clientHeight - element.scrollTop
      }),
    )
    .toBeLessThanOrEqual(1)
  await expect(page.locator('.writing-requirements')).toContainText('10–40 words')
  await expect(page.locator('.studio-feedback')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('writing prepares its task, reviews edits with evidence and archives the latest draft', async ({
  page,
  nb,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await expect(page.locator('.studio-editor')).toBeVisible()
  await expect(page.locator('.practice-head h1')).toHaveText('Una giornata speciale')
  await expect(page.locator('.writing-requirements')).toContainText('10–40 words')
  await expect(
    page.getByRole('button', { name: en.journey.writingPrompt, exact: true }),
  ).toHaveCount(0)
  const sid = Number(new URL(page.url()).pathname.split('/').at(-1))
  const path = `${nb.api}/practice/${sid}`
  const source = 'Ieri ho andato al mare con mia sorella e abbiamo mangiato un gelato.'
  await page.locator('.studio-editor').fill(source)
  await expect(page.getByRole('button', { name: en.studio.hint, exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: en.studio.evaluate, exact: true }).click()
  await expect(page.locator('#writing-review-title')).toBeFocused()
  await expect(page.locator('.writing-corrections')).toContainText('sono andato')
  await expect(page.locator('.review-highlights .is-good')).toBeVisible()
  await page.locator('.writing-requirement-details > summary').click()
  await expect(page.locator('.writing-requirement-details')).toContainText('13 words')
  expect((await nb.get(path)).state.feedback.requirements.at(-1).status).toBe('met')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.locator('.writing-requirement-details > summary').click()
  await page.getByRole('button', { name: en.studio.backTo.writing, exact: true }).click()
  await expect(page.locator('.skip-content')).not.toBeFocused()
  await page.evaluate(() => window.scrollTo(0, 0))
  const latest = source + ' Che bella giornata.'
  await page.locator('.studio-editor').fill(latest)
  await expect(page.getByText(en.writingReview.stale)).toBeVisible()
  await page.getByRole('button', { name: en.studio.finish, exact: true }).click()
  await expect(page).toHaveURL(/\/writing\/history$/)
  await openRecord(page)
  await expect(page.locator('.studio-editor')).toHaveValue(latest)
  await expect(page.locator('.studio-editor')).toBeDisabled()
})
