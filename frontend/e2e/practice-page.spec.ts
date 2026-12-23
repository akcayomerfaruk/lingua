import { en, expect, test } from './notebook'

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
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('checkbox')).not.toBeChecked()
  const confirm = dialog.getByRole('button', { name: en.reading.history.finishAction, exact: true })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await confirm.click()
  await expect(page).toHaveURL(/\/study$/)
  const after = await nb.get(`${nb.api}/stats/daily`)
  expect(after.at(-1).practiced).toBe(before.at(-1).practiced + 1)
  expect(errors).toEqual([])
})

test('each independent practice has an opt-in history and reopens its original content', async ({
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
    await expect(page.locator('.notebook-message').getByRole('link')).toHaveCount(0)
    await page.getByRole('link', { name: en.common.back, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${base}$`))
    if (mode === 'shadowing' || mode === 'pronunciation') {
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
    await page
      .getByRole('button', {
        name:
          mode === 'chat'
            ? en.chat.finish
            : mode === 'speaking'
              ? en.speaking.finish
              : en.studio.finish,
        exact: true,
      })
      .click()
    const dialog = page.getByRole('dialog')
    const keep = dialog.getByRole('checkbox')
    await expect(keep).not.toBeChecked()
    await keep.check()
    await dialog
      .getByRole('button', {
        name:
          mode === 'chat' || mode === 'speaking'
            ? en.chat.skipReview
            : en.reading.history.finishAction,
        exact: true,
      })
      .click()
    await expect(page).toHaveURL(`${page.url().split('/languages')[0]}${base}/history`)
    await expect(page.locator('.reading-history-header').getByRole('link')).toHaveCount(0)
    const row = page.getByRole('link', { name: archivedTitle, exact: true })
    await expect(row.locator('.study-history-meta time, .study-history-open')).toHaveCount(0)
    if (mode === 'writing' || mode === 'shadowing' || mode === 'pronunciation') {
      const wordCount = (mode === 'writing' ? latest : source).split(' ').length
      await expect(row.locator('.study-history-meta')).toContainText(
        en.reading.wordCount.replace('{{count}}', String(wordCount)),
      )
      await expect(row.locator('.listening-history-excerpt')).toHaveCount(0)
    }
    await row.click()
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

test('late practice creation stays on the chosen page and discards transient content', async ({
  page,
  nb,
}) => {
  let release!: () => void
  let created!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const ready = new Promise<void>((resolve) => {
    created = resolve
  })
  let sessionId = 0
  await page.route(`${nb.api}/practice`, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue()
      return
    }
    const response = await route.fetch()
    sessionId = (await response.json()).id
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
  const discarded = page.waitForResponse((response) =>
    response.url().endsWith(`/${sessionId}/discard`),
  )
  release()
  expect((await discarded).ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/stats$/)
  expect((await page.request.get(`${nb.api}/practice/${sessionId}`)).status()).toBe(404)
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
  await expect(page.locator('.reading-sources')).toContainText(en.reading.freeHint_writing)
  await page.getByRole('button', { name: en.studio.sources.notebook, exact: true }).click()
  const words = page.locator('.reading-source-card').first()
  await words.getByRole('button', { name: en.reading.options.manual, exact: true }).click()
  await words.getByRole('checkbox').first().check()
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

test('failed carry shows retry and preserves the writing draft', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await page.locator('.studio-editor').fill('Keep this writing when switching fails.')
  await page.route(`${nb.api}/practice`, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
      : route.continue(),
  )
  await page
    .locator('.studio-carry')
    .getByRole('button', { name: en.studio.modes.chat, exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.reliability.leave, exact: true })
    .click()
  await expect(page.locator('.studio-error')).toBeVisible()
  await expect(page.locator('.studio-editor')).toHaveValue(
    'Keep this writing when switching fails.',
  )
  await expect(page.getByRole('button', { name: en.insights.retry, exact: true })).toBeVisible()
  await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(page.locator('.studio-error')).toBeVisible()
})

test('retrying a failed hint keeps text written after the failure', async ({ page, nb }) => {
  await page.goto(`${nb.base}/study/writing`)
  await page.getByRole('button', { name: en.studio.start.writing, exact: true }).click()
  await page.locator('.studio-editor').fill('The first version of this text.')
  const drafts: string[] = []
  await page.route('**/practice/*/actions', (route) => {
    const body = route.request().postDataJSON()
    if (body.action === 'draft') drafts.push(body.text)
    return body.action === 'hint'
      ? route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
      : route.continue()
  })
  await page.getByRole('button', { name: en.studio.hint, exact: true }).click()
  await expect(page.locator('.studio-error')).toBeVisible()
  await page.locator('.studio-editor').fill('A newer version of this text.')
  await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect.poll(() => drafts.at(-1)).toBe('A newer version of this text.')
  await expect(page.locator('.studio-error')).toBeVisible()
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
  await expect(page.locator('.writing-review .writing-requirement')).toContainText(
    en.writingReview.missing,
  )
  await expect(page.locator('.writing-review .writing-requirement blockquote')).toHaveText(
    'My sister uses a wheelchair.',
  )
  await expect(page.locator('.studio-feedback')).not.toContainText('Everything is complete!')
  await expect(page.locator('.writing-requirements')).toContainText('Write 80–120 words')
  await expect(page.getByText(en.writingReview.revisionWarning)).toBeVisible()
  await expect(page.getByText(en.writingReview.stale)).toHaveCount(0)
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
  await expect(draft).toHaveCSS('resize', 'none')
  const height = await draft.evaluate((element) => element.clientHeight)
  await draft.fill('Long draft line\n'.repeat(35))
  const overflow = await draft.evaluate((element) => {
    element.scrollTop = element.scrollHeight
    return { height: element.clientHeight, scrollTop: element.scrollTop }
  })
  expect(overflow.height).toBe(height)
  expect(overflow.scrollTop).toBeGreaterThan(0)
  await expect(page.locator('.writing-requirements')).toContainText('10-40 kelime yaz')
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
  await expect(page.locator('.desk-title')).toHaveText('Una giornata speciale')
  await expect(page.locator('.writing-requirements')).toContainText('10-40 kelime yaz')
  await expect(
    page.getByRole('button', { name: en.journey.writingPrompt, exact: true }),
  ).toHaveCount(0)
  const sid = Number(new URL(page.url()).pathname.split('/').at(-1))
  const path = `${nb.api}/practice/${sid}`
  const source = 'Ieri ho andato al mare con mia sorella e abbiamo mangiato un gelato.'
  await page.locator('.studio-editor').fill(source)
  await page.locator('.writing-hint-button').click()
  await expect(page.locator('.writing-task .studio-hint')).toContainText(
    'Önce nereye gittiğini yaz.',
  )
  await page.getByRole('button', { name: en.studio.evaluate, exact: true }).click()
  await expect(page.locator('#writing-review-title')).toBeFocused()
  await expect(page.locator('.writing-corrections')).toContainText('sono andato')
  await expect(page.locator('.writing-strengths')).toBeVisible()
  await expect(page.getByRole('button', { name: en.studio.evaluate, exact: true })).toBeDisabled()
  await page.locator('.writing-requirement-details > summary').click()
  await expect(page.locator('.writing-review .writing-review-requirements')).toContainText(
    '13 words',
  )
  expect((await nb.get(path)).state.feedback.requirements.at(-1).status).toBe('met')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.locator('.writing-task > details > summary').click()
  await page.locator('.writing-requirement-details > summary').click()
  await expect(page.locator('.skip-content')).not.toBeFocused()
  await page.evaluate(() => window.scrollTo(0, 0))
  const latest = source + ' Che bella giornata.'
  await page.locator('.studio-editor').fill(latest)
  await expect(page.getByText(en.writingReview.stale)).toBeVisible()
  await page.getByRole('button', { name: en.studio.finish, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: en.reading.history.finishAction, exact: true }).click()
  await expect(page).toHaveURL(/\/writing\/history$/)
  await page.getByRole('link', { name: 'Una giornata speciale', exact: true }).click()
  await expect(page.locator('.studio-editor')).toHaveValue(latest)
  await expect(page.locator('.studio-editor')).toBeDisabled()
})
