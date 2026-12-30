import { openRecord } from './helpers'
import { en, expect, test } from './notebook'

// The reading pages. The test server finds the evidence in the first 20 characters of a text.

test('a short reading stays in setup without generating questions', async ({ page, nb }) => {
  const generated: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && /reading\/(questions|history)$/.test(request.url()))
      generated.push(request.url())
  })
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto(`${nb.base}/study/reading`)
  const choice = page.getByRole('group', { name: en.studio.inputChoice })
  const generatedTab = choice.getByRole('button', { name: en.studio.input.generate, exact: true })
  const ownTab = choice.getByRole('button', { name: en.studio.input.own, exact: true })
  await expect(generatedTab).toHaveAttribute('aria-pressed', 'true')
  const topicChoice = page.getByRole('combobox', { name: en.reading.topic, exact: false })
  await topicChoice.click()
  await page.getByRole('option', { name: en.reading.topicCustom, exact: true }).click()
  await expect(topicChoice).toBeFocused()
  const topic = page.getByRole('textbox', { name: en.reading.topic, exact: true })
  await page.keyboard.press('Tab')
  await expect(topic).toBeFocused()
  await expect(topic).toHaveCSS('border-top-color', 'rgb(86, 120, 140)')
  await expect(topic).toHaveCSS('outline-style', 'none')
  await ownTab.focus()
  await page.keyboard.press('Enter')
  await expect(ownTab).toHaveAttribute('aria-pressed', 'true')
  const tab = (await ownTab.boundingBox())!
  const form = (await page.locator('#reading-setup').boundingBox())!
  expect(Math.abs(tab.y + tab.height - form.y)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  const title = page.getByRole('textbox', { name: en.reading.ownTitleLabel, exact: true })
  const text = page.getByRole('textbox', { name: en.reading.paste, exact: true })
  // Ruled paper keeps its colours while it is written on.
  for (const field of [title, text]) {
    await expect(field).not.toBeFocused()
    const edge = () => field.locator('..').evaluate((el) => getComputedStyle(el).borderTopColor)
    const resting = await edge()
    await field.focus()
    await expect(field).toHaveCSS('outline-style', 'none')
    expect(await edge()).toBe(resting)
  }
  await text.fill('A short private text.')
  await page.getByRole('button', { name: en.reading.start, exact: false }).click()
  await expect(page.locator('.reading-passage')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveText(en.reading.tooShort)
  await expect(text).toHaveValue('A short private text.')
  expect(generated).toEqual([])
})

test('reading back during question preparation keeps the form without a warning', async ({
  page,
  nb,
}) => {
  const passage =
    'A quiet morning by the lake near our village. The quiet water reflects the trees. During our visit we watched birds fly along the water and heard wind moving softly through the tall trees.'
  let releaseQuestions!: () => void
  const heldQuestions = new Promise<void>((resolve) => {
    releaseQuestions = resolve
  })
  await page.route('**/reading/questions', async (route) => {
    await heldQuestions
    await route.continue()
  })
  await page.goto(`${nb.base}/study/reading`)
  await page.getByRole('button', { name: en.studio.input.own, exact: true }).click()
  const title = page.getByRole('textbox', { name: en.reading.ownTitleLabel, exact: true })
  const text = page.getByRole('textbox', { name: en.reading.paste, exact: true })
  await title.fill('Morning by the lake')
  await text.fill(passage)
  const request = page.waitForRequest('**/reading/questions')
  await page.getByRole('button', { name: en.reading.start, exact: false }).click()
  const questions = await request
  try {
    await expect(page.getByRole('status')).toHaveText(en.reading.preparingQuestions)
    await page.getByRole('button', { name: en.common.back, exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(title).toHaveValue('Morning by the lake')
  } finally {
    releaseQuestions()
  }
  const response = await questions.response()
  expect(response?.ok()).toBeTruthy()
  await response?.finished()
  await expect(text).toHaveValue(passage)
  await expect(page.locator('.reading-passage')).toHaveCount(0)
})

test('reading history saves an exact passage and supports search, reopening and deletion', async ({
  page,
  nb,
}) => {
  const base = `${nb.base}/study/reading`
  const title = 'Morning by the lake'
  const firstLine = 'A quiet morning by the lake near our village.'
  const passage = `${firstLine}\n\n  The quiet water reflects the trees. During our visit we watched birds fly along the water and heard wind moving softly through the tall trees.  `
  const search = page.getByRole('searchbox', { name: en.reading.history.search })
  await page.setViewportSize({ width: 1440, height: 920 })
  await page.goto(base)
  await page.getByRole('link', { name: en.reading.history.title, exact: true }).click()
  await expect(
    page.getByRole('heading', { name: en.reading.history.empty, exact: true }),
  ).toBeVisible()
  await expect(search).toHaveCount(0)
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await page.getByRole('button', { name: en.studio.input.own, exact: false }).click()
  await page.getByRole('textbox', { name: en.reading.ownTitleLabel, exact: true }).fill(title)
  await expect(page.getByRole('button', { name: en.reading.start, exact: false })).toBeDisabled()
  await page.locator('textarea').first().fill(passage)
  let questionRequests = 0
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith('/reading/questions')) questionRequests++
  })
  let releaseQuestions!: () => void
  const heldQuestions = new Promise<void>((resolve) => {
    releaseQuestions = resolve
  })
  let releaseArchive!: () => void
  const heldArchive = new Promise<void>((resolve) => {
    releaseArchive = resolve
  })
  await page.route(
    '**/reading/questions',
    async (route) => {
      await heldQuestions
      await route.continue()
    },
    { times: 1 },
  )
  await page.route(
    '**/reading/history',
    async (route) => {
      await heldArchive
      await route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
    },
    { times: 1 },
  )
  await page.getByRole('button', { name: en.reading.start, exact: false }).click()
  try {
    try {
      await expect(page.getByRole('status')).toHaveText(en.reading.preparingQuestions)
      await expect(page.locator('.reading-passage')).toHaveCount(0)
    } finally {
      releaseQuestions()
    }
    await expect(page.getByRole('status')).toHaveText(en.reading.savingHistory)
    await expect(page.locator('.reading-passage')).toHaveCount(0)
  } finally {
    releaseArchive()
  }
  await expect(page.getByRole('alert')).toContainText(en.reading.history.saveError)
  await expect(page.locator('.reading-passage')).toHaveCount(0)
  const saving = page.waitForResponse(
    (response) =>
      response.url().endsWith('/reading/history') &&
      response.request().method() === 'POST' &&
      response.ok(),
  )
  await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await saving
  expect(questionRequests).toBe(1)
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: en.reading.questions, exact: true })).toBeVisible()
  await page.getByRole('button', { name: en.common.back, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('textbox', { name: en.reading.ownTitleLabel, exact: true }),
  ).toHaveValue(title)
  await page.getByRole('link', { name: en.reading.history.title, exact: true }).click()
  const entry = page.locator('.study-history-entry').filter({ hasText: title })
  await expect(page.locator('.history-record')).toContainText(firstLine)
  await openRecord(page)
  const sheet = (await page.locator('.reading-passage').boundingBox())!
  const side = (await page.locator('.reading-questions').boundingBox())!
  expect(sheet.x + sheet.width).toBeLessThanOrEqual(side.x)
  const check = page.getByRole('button', { name: en.reading.checkAnswers, exact: true })
  await expect(check).toBeDisabled()
  const questions = page.locator('.reading-question')
  const first = questions.first()
  await first.getByRole('radio').nth(1).check()
  await check.click()
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  await expect(questions.nth(1).getByRole('radio').first()).toBeEnabled()
  await expect(page.locator('.reading-score')).toHaveCount(0)
  // The mark fades after ten seconds, and pressing again starts the time anew. The text keeps its place.
  await page.clock.install()
  const locate = first.getByRole('button', { name: en.reading.locateEvidence, exact: true })
  const mark = page.locator('.reading-passage mark')
  const backToQuestion = page.getByRole('button', { name: en.reading.backToQuestion, exact: true })
  const unmarked = 'rgba(0, 0, 0, 0)'
  await locate.click()
  await expect(mark).toHaveText(firstLine.slice(0, 20))
  await expect(mark).toBeFocused()
  await expect(backToQuestion).toHaveCount(0)
  await page.clock.fastForward(8000)
  await locate.click()
  await page.clock.fastForward(8000)
  await expect(mark).not.toHaveCSS('background-color', unmarked)
  await page.clock.fastForward(2000)
  await expect(mark).toHaveCSS('background-color', unmarked)
  await expect(mark).toBeFocused()
  // On a phone the question is out of sight, so a button leads back to it while the mark is there.
  await page.setViewportSize({ width: 390, height: 844 })
  await locate.click()
  await expect(backToQuestion).toBeVisible()
  await page.clock.fastForward(10000)
  await expect(backToQuestion).toHaveCount(0)
  await locate.click()
  await backToQuestion.click()
  await expect(first.locator('.reading-question-feedback')).toBeFocused()
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/history$/)
  await expect(entry).toBeVisible()
  const searchLine = await search.evaluate((input) => getComputedStyle(input).borderBottomColor)
  await search.focus()
  await expect(search).toBeFocused()
  await expect(search).toHaveCSS('outline-style', 'none')
  await expect(search).toHaveCSS('box-shadow', 'none')
  await expect(search).toHaveCSS('border-bottom-width', '1px')
  await expect(search).toHaveCSS('border-bottom-color', searchLine)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: new RegExp(en.listening.sort) })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(entry).toBeFocused()

  await search.fill('unmatched')
  await expect(
    page.getByRole('heading', { name: en.reading.history.noMatches, exact: true }),
  ).toBeVisible()
  await search.clear()
  await expect(search).toBeFocused()
  await expect(entry).toBeVisible()
  await search.fill('LAKE')
  await openRecord(page)
  await expect(page.locator('.reading-passage')).toBeVisible()
  expect(await page.locator('.reading-passage').textContent()).toBe(passage)
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  await page.reload()
  await expect(page.locator('.reading-passage')).toBeVisible()
  expect(await page.locator('.reading-passage').textContent()).toBe(passage)
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  for (const index of [1, 2, 3]) await questions.nth(index).getByRole('radio').first().check()
  await check.click()
  for (const index of [1, 2, 3])
    await expect(questions.nth(index).getByRole('status')).toContainText(en.reading.verdictCorrect)
  await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')
  await expect(page.locator('.reading-score li')).toHaveCount(4)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(search).toHaveValue('LAKE')
  await expect(entry).toContainText('3 / 4')

  await page.setViewportSize({ width: 390, height: 840 })
  await expect(entry).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBeTruthy()
  const remove = page.getByRole('dialog', { name: title }).locator('.study-history-delete')
  await entry.click()
  await remove.click()
  await expect(
    page.getByRole('heading', { name: en.reading.history.deleteTitle, exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: en.common.cancel, exact: true }).click()
  await expect(entry).toBeVisible()
  await entry.click()
  await remove.click()
  await page.getByRole('button', { name: en.common.delete, exact: true }).click()
  await expect(entry).toHaveCount(0)
  const history = await nb.get(`${nb.api}/reading/history`)
  expect(history.items).toEqual([])
  await search.clear()
  await expect(search).toHaveCount(0)
})

test('reading groups collected words and topics and shows both in the top notice', async ({
  page,
  nb,
}) => {
  const url = `${nb.api}/reading`
  const choices = [
    { word: 'camminano piano', term: 'give up', kind: 'phrase', meaning: 'Stop trying' },
    { word: 'sulla spiaggia', term: 'Try to + verb', kind: 'topic', meaning: 'Express an attempt' },
  ]
  const responses = choices.map((choice) => ({
    ...choice,
    reliable: true,
    level: 'A2',
    existing_id: null,
    description: 'A short explanation of this verb pattern.',
    explanation: 'This describes an attempt in the passage.',
    example: 'She gave up trying to repair the old bicycle.',
    translation: 'Bisikleti tamir etmeye çalışmaktan vazgeçti.',
    token: choice.kind,
  }))
  await page.route(`${url}/explain`, (route) => {
    const payload = route.request().postDataJSON()
    expect(payload.kind).toBeUndefined()
    return route.fulfill({ json: responses.find((item) => item.word === payload.selection) })
  })
  const saved: string[] = []
  const prepared: string[] = []
  await page.route(`${url}/prepare`, (route) => {
    prepared.push(route.request().postDataJSON().token)
    return route.fulfill({
      json: responses.find((item) => item.token === route.request().postDataJSON().token),
    })
  })
  await page.route(`${url}/save`, (route) => {
    const { tokens } = route.request().postDataJSON()
    saved.push(...tokens)
    return route.fulfill({
      json: { added: { words: +(tokens[0] === 'phrase'), topics: +(tokens[0] === 'topic') } },
    })
  })
  await page.setViewportSize({ width: 390, height: 840 })
  await page.goto(`${nb.base}/study/reading`)
  await page.getByRole('slider').press('Home')
  await page.getByRole('button', { name: new RegExp(en.reading.start) }).click()
  const passage = page.locator('.reading-passage')
  await expect(page.locator('.reading-paper-level')).toHaveText('A2')
  for (const choice of choices) {
    await passage.evaluate((node, word) => {
      const text = node.querySelector('p')!.firstChild!
      const start = text.textContent!.indexOf(word)
      const range = document.createRange()
      range.setStart(text, start)
      range.setEnd(text, start + word.length)
      window.getSelection()!.removeAllRanges()
      window.getSelection()!.addRange(range)
    }, choice.word)
    await page.getByRole('button', { name: en.reading.explain, exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText(choice.meaning, { exact: true })).toBeVisible()
    if (choice.kind === 'phrase') {
      await expect(
        dialog
          .locator('.modal-footer')
          .getByRole('button', { name: en.reading.collectForReading, exact: true }),
      ).toBeVisible()
    }
    await dialog.getByRole('button', { name: en.reading.collectForReading, exact: true }).click()
    await expect(dialog).toHaveCount(0)
  }
  await page.getByRole('button', { name: `${en.reading.collectedTitle} 2`, exact: true }).click()
  const collection = page.getByRole('dialog', { name: en.reading.collectedTitle })
  await expect(
    collection.getByRole('heading', { name: `${en.reading.destinations.word} 1` }),
  ).toBeVisible()
  await expect(
    collection.getByRole('heading', { name: `${en.reading.destinations.topic} 1` }),
  ).toBeVisible()
  await expect(collection.getByRole('checkbox', { checked: true })).toHaveCount(2)
  expect(prepared, 'nothing is prepared before it is chosen').toEqual([])
  await collection
    .getByRole('button', { name: en.reading.addCollected_other.replace('{{count}}', '2') })
    .click()
  const toast = page.locator('.operation-notification-card')
  await expect(toast).toHaveCount(1)
  await expect(
    toast.getByText(en.reading.wordsAdded_one.replace('{{count}}', '1'), { exact: true }),
  ).toBeVisible()
  await expect(
    toast.getByText(en.reading.topicsAdded_one.replace('{{count}}', '1'), { exact: true }),
  ).toBeVisible()
  expect(saved.toSorted()).toEqual(['phrase', 'topic'])
  const geometry = await toast.evaluate((card) => {
    const box = card.getBoundingClientRect()
    const stack = card.parentElement!.getBoundingClientRect()
    return { offset: Math.abs(box.x + box.width / 2 - stack.x - stack.width / 2), top: box.y }
  })
  expect(geometry.offset).toBeLessThanOrEqual(1)
  const header = (await page.locator('.notebook-masthead').boundingBox())!
  // Just under the top bar, never over it.
  expect(geometry.top).toBeGreaterThanOrEqual(header.y + header.height)
  expect(geometry.top).toBeLessThan(header.height + 50)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('reading history groups its records by month and changes order with the sort control', async ({
  page,
  nb,
}) => {
  const entry = { level: 'A2', word_count: 206, question_count: 0, correct_count: null }
  const items = [
    { ...entry, run_id: 'a', title: 'A Day in the City', finished_at: '2026-11-23T16:00:00Z' },
    {
      ...entry,
      run_id: 'b',
      title: 'A Wonderful Saturday at the Park',
      finished_at: '2026-11-23T15:00:00Z',
    },
    {
      ...entry,
      run_id: 'c',
      title: 'An Afternoon at the Library',
      finished_at: '2026-10-21T15:00:00Z',
    },
  ]
  await page.route('**/reading/history?*', (route) => {
    const sort = new URL(route.request().url()).searchParams.get('sort')
    return route.fulfill({
      json: { page: 1, total_pages: 1, items: sort === 'oldest' ? [...items].reverse() : items },
    })
  })
  await page.setViewportSize({ width: 1440, height: 920 })
  await page.goto(`${nb.base}/study/reading/history`)
  const months = page.locator('.history-month')
  const sort = page.getByRole('combobox', { name: new RegExp(en.listening.sort) })
  await expect(months).toHaveCount(2)
  await expect(months.first().getByRole('listitem')).toHaveCount(2)
  await expect(months.last().getByRole('listitem')).toHaveCount(1)
  await sort.click()
  await page.getByRole('option', { name: en.listening.oldest, exact: true }).click()
  await expect(page).toHaveURL(/\?sort=oldest$/)
  // The earlier order stays until the new one has arrived.
  await expect(months.first().getByRole('listitem')).toHaveCount(1)
  await expect(months.first().getByRole('listitem')).toContainText('An Afternoon at the Library')
  await page.setViewportSize({ width: 390, height: 840 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBeTruthy()
  const month = (await months.first().getByRole('heading', { level: 2 }).boundingBox())!
  const row = (await months.first().locator('.study-history-entry').boundingBox())!
  expect(month.y + month.height).toBeLessThan(row.y)
})
