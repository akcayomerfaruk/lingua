import { en, expect, test } from './notebook'

// Adding words and topics, their lists and the model settings.

test('dirty topic draft survives canceling close and is discarded explicitly', async ({
  page,
  nb,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${nb.base}/topics`)
  await page.getByRole('button', { name: en.topics.add, exact: false }).first().click()
  const form = page.getByRole('dialog').locator('form.entry-form')
  await form.locator('input').first().fill('Unsaved draft')
  await page.keyboard.press('Escape')
  await expect(page.getByText(en.reliability.unsaved, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: en.library.wordKeepEditing, exact: true }).click()
  await expect(form.locator('input').first()).toHaveValue('Unsaved draft')
  await page.getByRole('dialog').getByRole('button', { name: en.common.close, exact: true }).click()
  await page.getByRole('button', { name: en.library.wordDiscard, exact: true }).click()
  await expect(form).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('today scrolls again after discarding a quick-add draft', async ({ page, nb }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 720 })
    await page.goto(`${nb.base}/today`)
    const add = page.locator('.desk-quick button').first()
    const pageOverflow = () => page.evaluate(() => document.body.style.overflow)
    const initialOverflow = await pageOverflow()
    await add.click()
    const form = page.locator('.quick-add-panel')
    const word = form.locator('[data-quick-add-first]')
    await word.fill('Discarded draft')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: en.library.wordKeepEditing, exact: true }).click()
    await expect(word).toHaveValue('Discarded draft')
    expect(await pageOverflow()).toBe('hidden')

    await form.getByRole('button', { name: en.common.close, exact: true }).click()
    await page.getByRole('button', { name: en.library.wordDiscard, exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(add).toBeFocused()
    await expect.poll(pageOverflow).toBe(initialOverflow)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(720)
    // A reload brings the old position back, which can already be the end of this short page.
    await page.evaluate(() => scrollTo(0, 0))
    const start = await page.evaluate(() => scrollY)
    await page.mouse.move(30, 250)
    await page.mouse.wheel(0, 300)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(start)
  }
})

test('inline label colors open on a semicircle and persist in both forms', async ({ page, nb }) => {
  const labelName = 'Inline color tag'
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const item of [
    { path: 'words', width: 1440, name: 'Word color sample', color: 'blue', hex: '#6488a6' },
    { path: 'topics', width: 320, name: 'Topic color sample', color: 'purple', hex: '#8779a5' },
  ] as const) {
    await page.setViewportSize({ width: item.width, height: 820 })
    await page.goto(`${nb.base}/${item.path}`)
    await page.locator('.notebook-heading .notebook-add-button').click()
    const form = page.locator('form.entry-form')
    await form.locator('input').first().fill(item.name)
    await form.locator('.quick-add-more > summary').click()
    const textBox = form.locator('textarea:visible').first()
    const height = await textBox.evaluate((element) => element.clientHeight)
    await expect(textBox).toHaveCSS('resize', 'none')
    await expect(textBox).toHaveCSS('overflow-y', 'auto')
    await textBox.fill('A line of text\n'.repeat(35))
    const overflow = await textBox.evaluate((element) => {
      element.scrollTop = element.scrollHeight
      return { height: element.clientHeight, scrollTop: element.scrollTop }
    })
    expect(overflow.height).toBe(height)
    expect(overflow.scrollTop).toBeGreaterThan(0)
    await textBox.clear()
    await form.locator('.entry-label-options > button:last-child').click()
    const editor = form.locator('.entry-label-create')
    const name = editor.getByRole('textbox', { name: en.labels.namePlaceholder, exact: true })
    const trigger = editor.locator('.entry-label-color-trigger')
    const palette = editor.getByRole('group', { name: en.labels.color, exact: true })
    await name.fill(labelName)
    const animate = item.path === 'words'
    await page.emulateMedia({ reducedMotion: animate ? 'no-preference' : 'reduce' })
    // Allowing motion again replays the panel's entrance; measure once it has stopped.
    await page.locator('.entry-dialog').evaluate(async (dialog) => {
      await Promise.all(dialog.getAnimations().map((animation) => animation.finished))
    })
    // Start with the trigger against the top edge, where the arc has no room above it.
    await trigger.evaluate((element) => {
      const body = element.closest('.entry-dialog-body')!
      body.scrollTop += element.getBoundingClientRect().top - body.getBoundingClientRect().top - 2
    })
    await trigger.click()
    await expect(palette.getByRole('button')).toHaveCount(9)
    const triggerBox = (await trigger.boundingBox())!
    const nameBox = (await name.boundingBox())!
    const paletteBox = (await palette.boundingBox())!
    const origin = {
      x: triggerBox.x + triggerBox.width / 2,
      y: triggerBox.y + triggerBox.height / 2,
    }
    expect(nameBox.x + nameBox.width - triggerBox.x - triggerBox.width).toBeCloseTo(5, 0)
    expect(Math.abs(nameBox.y + nameBox.height / 2 - origin.y)).toBeLessThanOrEqual(1)
    await expect(trigger.locator('span')).toHaveCSS('visibility', 'hidden')
    await expect(editor.locator('.entry-label-color-popover')).toHaveCSS(
      'background-color',
      'rgba(0, 0, 0, 0)',
    )
    await expect(palette.getByRole('button').first().locator('span')).toHaveCSS('width', '18px')
    if (animate) {
      const starts = await palette.evaluate((group) => {
        const buttons = [...group.querySelectorAll('button')]
        const animations = buttons.flatMap((button) => button.getAnimations())
        for (const animation of animations) {
          animation.pause()
          animation.currentTime = 0
        }
        const positions = buttons.map((button) => {
          const box = button.getBoundingClientRect()
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        })
        animations.forEach((animation) => animation.finish())
        return { count: animations.length, positions }
      })
      expect(starts.count).toBe(9)
      for (const start of starts.positions) {
        expect(start.x).toBeCloseTo(origin.x, 0)
        expect(start.y).toBeCloseTo(origin.y, 0)
      }
    } else {
      await expect(palette.getByRole('button').first()).toHaveCSS('animation-name', 'none')
    }
    const centers = await palette.getByRole('button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect()
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      }),
    )
    const first = centers[0]
    const last = centers[centers.length - 1]
    const radius = (last.x - first.x) / 2
    expect(last.y).toBeCloseTo(first.y, 0)
    expect(first.y).toBeCloseTo(origin.y, 0)
    expect(centers[4].y).toBeLessThan(first.y - 75)
    for (const center of centers) {
      expect(Math.hypot(center.x - first.x - radius, center.y - first.y)).toBeCloseTo(radius, 0)
    }
    const bounds = await page.locator('.entry-dialog-body').evaluate((body) => {
      const { left, top } = body.getBoundingClientRect()
      return { left, top, right: left + body.clientWidth }
    })
    expect(paletteBox.y).toBeGreaterThanOrEqual(bounds.top)
    expect(paletteBox.x).toBeGreaterThanOrEqual(bounds.left)
    expect(paletteBox.x + paletteBox.width).toBeLessThanOrEqual(bounds.right)
    await expect(
      palette.getByRole('button', { name: en.labels.colors.red, exact: true }),
    ).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(
      palette.getByRole('button', { name: en.labels.colors.orange, exact: true }),
    ).toBeFocused()
    const popup = editor.locator('.entry-label-color-popover')
    if (animate) {
      await popup.evaluate((element) => {
        element.getAnimations({ subtree: true }).forEach((animation) => {
          animation.playbackRate = 0.1
        })
      })
    }
    await page.keyboard.press('Escape')
    if (animate) {
      await expect(popup).toHaveAttribute('inert', '')
      await expect(trigger.locator('span')).toHaveCSS('visibility', 'hidden')
      const closing = await popup.evaluate(async (element) => {
        const animations = element.getAnimations({ subtree: true })
        // A reversed animation reports its new speed only once it has started.
        await Promise.all(animations.map((animation) => animation.ready))
        const rates = animations.map((animation) => animation.playbackRate)
        for (const animation of animations) {
          animation.pause()
          animation.currentTime = 0
        }
        const centers = [...element.querySelectorAll('button')].map((button) => {
          const box = button.getBoundingClientRect()
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        })
        animations.forEach((animation) => animation.finish())
        return { rates, centers }
      })
      expect(closing.rates).toHaveLength(9)
      expect(closing.rates.every((rate) => rate < 0)).toBe(true)
      for (const center of closing.centers) {
        expect(center.x).toBeCloseTo(origin.x, 0)
        expect(center.y).toBeCloseTo(origin.y, 0)
      }
    }
    await expect(popup).toHaveCount(0)
    await expect(trigger.locator('span')).toHaveCSS('visibility', 'visible')
    await expect(trigger).toBeFocused()
    await trigger.click()
    await name.click()
    await expect(popup).toHaveCount(0)
    await expect(name).toBeFocused()
    await trigger.click()
    await palette
      .getByRole('button', { name: en.labels.colors[item.color], exact: true })
      .press('Enter')
    await expect(popup).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await expect(trigger).toHaveAttribute(
      'aria-label',
      `${en.labels.color}: ${en.labels.colors[item.color]}`,
    )
    const labelResponse = page.waitForResponse(
      (response) =>
        response.url().includes('/labels?scope=') && response.request().method() === 'POST',
    )
    await editor.getByRole('button', { name: en.labels.add, exact: true }).click()
    expect((await (await labelResponse).json()).color).toBe(item.hex)
    await expect(form.getByRole('button', { name: labelName, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    if (item.path === 'words') await form.locator('input[required]').nth(1).fill('Sample meaning')
    else await form.locator('textarea[required]').fill('Sample description')
    const entryResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/notebooks/${nb.id}/${item.path}`) &&
        response.request().method() === 'POST',
    )
    await page.getByRole('dialog').getByRole('button', { name: en.common.add, exact: true }).click()
    const entry = await (await entryResponse).json()
    expect(entry.labels).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: labelName, color: item.hex })]),
    )
    await expect(form).toHaveCount(0)
  }
})

test('late topic suggestion does not overwrite edits made while waiting', async ({ page, nb }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/topics/suggest', async (route) => {
    await gate
    await route.fulfill({
      json: { description: 'Generated description', level: 'A1', model: 'test' },
    })
  })
  await page.goto(`${nb.base}/topics`)
  await page.getByRole('button', { name: en.topics.add, exact: false }).first().click()
  const form = page.getByRole('dialog').locator('form.entry-form')
  await form.locator('input').first().fill('Original topic')
  const pending = page.waitForRequest('**/topics/suggest')
  await form.getByRole('button', { name: en.library.wordSuggestion, exact: true }).click()
  await pending
  await form.locator('textarea').fill('My own explanation typed while waiting')
  const response = page.waitForResponse('**/topics/suggest')
  release()
  await response
  await expect(
    form.getByRole('button', { name: en.library.wordSuggestion, exact: true }),
  ).toBeEnabled()
  await expect(form.locator('textarea')).toHaveValue('My own explanation typed while waiting')
})

test('late word details cannot replace a meaning typed while waiting', async ({ page, nb }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/words/suggest', (route) =>
    route.fulfill({
      json: {
        senses: [{ part_of_speech: 'verb', meanings: { tr: 'oynamak' } }],
        model: 'test',
        source: 'ai',
      },
    }),
  )
  await page.route('**/words/suggest/details', async (route) => {
    await gate
    await route.fulfill({
      json: {
        part_of_speech: 'verb',
        phonetic: '/play/',
        level: 'A1',
        example_sentence: 'I play.',
        model: 'test',
        source: 'ai',
      },
    })
  })
  await page.goto(`${nb.base}/words`)
  await page.getByRole('button', { name: en.words.add, exact: false }).first().click()
  const form = page.locator('form.entry-form')
  await form.locator('input').first().fill('play')
  const pending = page.waitForRequest('**/words/suggest/details')
  const suggest = form.getByRole('button', { name: en.library.wordSuggestion, exact: true })
  const before = (await suggest.boundingBox())!
  await suggest.click()
  await pending
  const during = (await suggest.boundingBox())!
  expect(during.width).toBe(before.width)
  expect(during.height).toBe(before.height)
  await form.locator('input').nth(1).fill('My edited meaning')
  const response = page.waitForResponse('**/words/suggest/details')
  release()
  await response
  await expect(suggest).toBeEnabled()
  await expect(form.locator('input').nth(1)).toHaveValue('My edited meaning')
})

test('word fields filter typed searches, support keyboard selection and clearing on desktop and mobile', async ({
  page,
  nb,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`${nb.base}/words?add=1`)
    await page.getByText(en.quickAdd.more, { exact: true }).click()
    const type = page.getByRole('combobox', { name: en.words.fields.part_of_speech, exact: true })
    await expect(type).toHaveValue('')
    await expect(type).toHaveAttribute('placeholder', en.common.notSelected)
    await type.click()
    await expect(
      page.getByRole('option', { name: en.common.notSelected, exact: true }),
    ).toHaveAttribute('aria-selected', 'true')
    await type.fill('ver')
    await expect(page.getByRole('option')).toHaveCount(2)
    await expect(
      page.getByRole('option', { name: en.words.partsOfSpeech.verb, exact: true }),
    ).toBeVisible()
    await page.keyboard.press('Home')
    await page.keyboard.press('Enter')
    await expect(type).toHaveValue(en.words.partsOfSpeech.verb)
    await page.keyboard.press('Tab')
    const level = page.getByRole('combobox', { name: en.words.fields.level, exact: true })
    await level.fill('b')
    await expect(page.getByRole('option')).toHaveCount(2)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(level).toHaveValue('B2')
    await level.fill('no match')
    await expect(page.getByRole('option')).toHaveCount(0)
    await expect(page.locator('.entry-dialog').getByRole('status')).toContainText(
      en.usability.noMatches,
    )
    await page.keyboard.press('Escape')
    await expect(level).toHaveValue('B2')
    await expect(page.getByRole('dialog')).toBeVisible()
    await type.fill('')
    await page.keyboard.press('Tab')
    await level.fill('')
    await page.keyboard.press('Tab')
    await expect(type).toHaveValue('')
    await expect(level).toHaveValue('')
    await level.click()
    await page.getByRole('option', { name: 'A1', exact: true }).click()
    await level.click()
    await page.getByRole('option', { name: en.common.notSelected, exact: true }).click()
    await expect(level).toHaveValue('')
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy()
  }
})

test('word study extends search to the right-aligned filters and shares the add form', async ({
  page,
  nb,
}) => {
  const word = await nb.addWord('picker filter sample', 'örnek', {
    part_of_speech: 'noun',
    level: 'B2',
  })
  await nb.startLearning('words', word.id)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(`${nb.base}/study/vocabulary?mode=learn&q=picker+filter+sample`)
  const search = page.getByRole('searchbox', { name: en.words.searchPlaceholder })
  const level = page.getByRole('combobox', { name: en.words.fields.level })
  const part = page.getByRole('combobox', { name: en.words.fields.part_of_speech })
  const grid = page.locator('.study-picker-grid')
  await expect(grid.locator('.study-picker-fiche')).toHaveCount(1)
  const searchBox = (await search.boundingBox())!
  const levelBox = (await level.boundingBox())!
  const partBox = (await part.boundingBox())!
  const gridBox = (await grid.boundingBox())!
  expect(Math.abs(searchBox.x - gridBox.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(levelBox.x - searchBox.x - searchBox.width - 16)).toBeLessThanOrEqual(1)
  expect(partBox.x + partBox.width).toBeLessThanOrEqual(gridBox.x + gridBox.width + 1)
  await level.focus()
  await level.press('ArrowDown')
  await expect(page.getByRole('listbox', { name: en.words.fields.level })).toBeVisible()
  await level.press('ArrowDown')
  await level.press('Enter')
  await expect(level).toContainText('A1')
  await expect(page.getByText(en.words.noResults, { exact: true })).toBeVisible()
  await level.click()
  await page.getByRole('option', { name: 'B2', exact: true }).click()
  await part.click()
  await page.getByRole('option', { name: en.words.partsOfSpeech.noun, exact: true }).click()
  await expect(grid.locator('.study-picker-fiche')).toHaveCount(1)

  // Each tab has its own fields; the new ones are there with their introduction.
  await page.getByRole('button', { name: en.todayAgenda.repeat, exact: true }).click()
  await expect(page.getByText(en.lessonNotebook.reviewIntro, { exact: true })).toBeVisible()
  await expect(level).toContainText('B2')
  await expect(part).toContainText(en.words.partsOfSpeech.noun)
  await expect(page.getByRole('link', { name: en.lessonHistory.words })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  expect((await level.boundingBox())!.y).toBeGreaterThan((await search.boundingBox())!.y)
  await part.click()
  await expect(page.getByRole('listbox', { name: en.words.fields.part_of_speech })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await part.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)

  await page.getByRole('button', { name: en.words.add, exact: true }).click()
  const form = page.locator('form.entry-form')
  await expect(form.locator('textarea').first()).toBeHidden()
  await form.locator('.quick-add-more > summary').click()
  await expect(form.locator('summary').filter({ hasText: en.library.wordRelations })).toBeVisible()
  await form.locator('input').first().fill('Unsaved word')
  await page.keyboard.press('Escape')
  const confirm = page.getByRole('dialog', { name: en.library.wordUnsavedTitle })
  await expect(confirm).toContainText(en.library.wordUnsavedMessage)
  await confirm.getByRole('button', { name: en.library.wordKeepEditing }).click()
  await expect(form.locator('input').first()).toHaveValue('Unsaved word')
  await page.keyboard.press('Escape')
  await expect(confirm.getByRole('radio', { name: en.common.save })).toBeChecked()
  await confirm.getByRole('radio', { name: en.library.wordDiscard }).check()
  await confirm.getByRole('button', { name: en.library.wordDiscard }).click()
  await expect(form).toHaveCount(0)
})

test('topic pages navigate across boundaries without loading the full list', async ({
  page,
  nb,
}) => {
  for (let i = 0; i < 12; i++)
    await nb.addTopic(`Paged ${String(i).padStart(2, '0')}`, 'Pagination topic')
  const listRequests: string[] = []
  page.on('request', (req) => {
    if (req.url() === `${nb.api}/topics/export` && req.method() === 'GET')
      listRequests.push(req.url())
  })
  await page.goto(`${nb.base}/topics`)
  await page.getByRole('searchbox').fill('Paged')
  await expect(page.locator('.notebook-list > li')).toHaveCount(10)
  await expect(page.locator('.notebook-list > li').last()).toContainText('Paged 09')
  // Only an entry with a page of its own is turned; beside the list one is chosen from the list.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Paged 09', exact: true }).click()
  await page.getByRole('button', { name: en.editor.next, exact: true }).click()
  await expect(page.locator('.entry-detail-title')).toHaveText('Paged 10')
  await expect(page).toHaveURL(/page=2/)
  expect(listRequests).toEqual([])
})

test('notebook organizer only supports deleting and ordering', async ({ page }) => {
  await page.goto('/languages')
  await page.getByRole('button', { name: en.notebookLibrary.manage, exact: true }).click()
  const cards = page.locator('.notebook-organizer-card')
  await expect(cards).toHaveCount(1)
  await expect(cards.locator('.notebook-organizer-edit')).toHaveCount(0)
  await expect(cards.locator('.notebook-organizer-delete')).toHaveCount(1)
  await expect(cards.locator('.notebook-organizer-grip')).toHaveCount(1)
})

test('settings starts with the study assistant without data or backup controls', async ({
  page,
}) => {
  await page.goto('/settings')
  await expect(
    page
      .locator('.studio-settings > header:first-child')
      .getByRole('heading', { name: en.studio.aiTitle, exact: true }),
  ).toBeVisible()
  await expect(
    page.locator(
      '.studio-settings input[type=checkbox],.studio-settings input[type=file],.studio-settings a[download]',
    ),
  ).toHaveCount(0)
  await expect(page.getByRole('group', { name: en.studio.aiTitle, exact: true })).toBeVisible()
})

test('settings models open beside the trigger, stay in view and remain a draft until saved', async ({
  page,
}) => {
  const modelOrder = [
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
  ]
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/settings')
    const trigger = page.getByRole('button', { name: new RegExp(en.studio.chooseModel) })
    const menu = page.getByRole('group', { name: en.studio.chooseModel, exact: true })
    const save = page.getByRole('button', { name: en.common.save, exact: true })
    const current = await trigger.locator('code').textContent()
    await trigger.click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(menu.locator('button small')).toHaveText(modelOrder)
    await expect(menu.getByRole('button', { pressed: true })).toContainText(current!)
    const triggerBox = (await trigger.boundingBox())!
    const menuBox = (await menu.boundingBox())!
    const [first, second] = await Promise.all([
      menu.getByRole('button').nth(0).boundingBox(),
      menu.getByRole('button').nth(1).boundingBox(),
    ])
    expect(menuBox.x).toBeCloseTo(triggerBox.x, 0)
    expect(menuBox.width).toBeCloseTo(triggerBox.width, 0)
    // Below when there is room, otherwise above; never over the trigger.
    if (width === 1440) expect(menuBox.y).toBeGreaterThan(triggerBox.y + triggerBox.height)
    else
      expect(
        menuBox.y > triggerBox.y + triggerBox.height || menuBox.y + menuBox.height < triggerBox.y,
      ).toBeTruthy()
    expect(menuBox.y).toBeGreaterThanOrEqual(0)
    expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(850)
    expect(second!.y).toBeGreaterThan(first!.y + first!.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    await page.keyboard.press('Tab')
    await expect(menu.getByRole('button').first()).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
    await trigger.click()
    await page.mouse.click(4, 400)
    await expect(menu).toBeHidden()
    await trigger.click()
    await menu.getByRole('button', { pressed: true }).click()
    await expect(save).toBeDisabled()
    await trigger.click()
    const alternative = menu.getByRole('button', { pressed: false }).first()
    const model = await alternative.locator('small').textContent()
    await alternative.click()
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
    await expect(trigger.locator('code')).toHaveText(model!)
    await expect(save).toBeEnabled()
    await trigger.click()
    await expect(menu.locator('button small')).toHaveText(modelOrder)
    await expect(menu.getByRole('button', { pressed: true })).toContainText(model!)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: en.common.cancel, exact: true }).click()
    await expect(trigger.locator('code')).toHaveText(current!)
    await expect(save).toBeDisabled()
  }
})

test('model settings use the shared success and error notices', async ({ page }) => {
  let saves = 0
  await page.route('**/api/ai/models/selected', (route) => {
    if (++saves === 1)
      return route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
    return route.continue()
  })
  await page.goto('/settings')
  await page.getByRole('button', { name: new RegExp(en.studio.chooseModel) }).click()
  await page.locator('.ai-model-options button[aria-pressed=false]').first().click()
  const save = page.getByRole('button', { name: en.common.save, exact: true })
  await save.click()
  await expect(
    page.locator('.operation-notification-card.is-error').getByRole('alert'),
  ).toBeVisible()
  await expect(save).toBeEnabled()
  await save.click()
  await expect(
    page.locator('.operation-notification-card.is-success').getByRole('status'),
  ).toHaveText(en.studio.settingsSaved)
})

test('a simple cross-origin browser POST cannot delete a notebook', async ({ page, nb }) => {
  await page.goto('http://localhost:5179/')
  await page.evaluate(async (api) => {
    await fetch(`${api}/deletion`, {
      method: 'POST',
      mode: 'no-cors',
      credentials: 'include',
    }).catch(() => {})
  }, nb.api)
  expect((await nb.get(nb.api)).id).toBe(nb.id)
})

test('a suggestion replaces typed text, which one link brings back', async ({ page, nb }) => {
  await page.route('**/topics/suggest', (route) =>
    route.fulfill({
      json: { description: 'Generated description', level: 'A1', model: 'test' },
    }),
  )
  await page.goto(`${nb.base}/topics`)
  await page.locator('.notebook-heading .notebook-add-button').click()
  const form = page.getByRole('dialog').locator('form.entry-form')
  await form.locator('input').first().fill('Original topic')
  await form.locator('textarea').fill('My own words')
  await form.getByRole('button', { name: en.library.wordSuggestion, exact: true }).click()
  await expect(form.locator('textarea')).toHaveValue('Generated description')
  const restore = form.getByRole('button', { name: en.library.restoreSuggestion, exact: true })
  await restore.click()
  await expect(form.locator('textarea')).toHaveValue('My own words')
  await expect(restore).toHaveCount(0)
})

test('a missing field is explained in the app language beside the field', async ({ page, nb }) => {
  await page.goto(`${nb.base}/words`)
  await page.locator('.notebook-heading .notebook-add-button').click()
  const dialog = page.getByRole('dialog')
  const [word, meaning] = [0, 1].map((n) => dialog.locator('form input[required]').nth(n))
  const add = dialog.getByRole('button', { name: en.common.add, exact: true })
  const message = page.locator('.field-message')
  await add.click()
  await expect(message).toHaveCount(1)
  await expect(message).toHaveText(en.fieldMessage.required)
  await expect(word).toBeFocused()
  await expect(word).toHaveAttribute('aria-invalid', 'true')
  await word.fill('car')
  await expect(message).toHaveCount(0)
  await add.click()
  await expect(meaning).toBeFocused()
  await expect(message).toBeVisible()
  const field = (await meaning.boundingBox())!
  const box = (await message.boundingBox())!
  expect(box.x).toBeCloseTo(field.x, 0)
  expect(box.y).toBeGreaterThan(field.y + field.height)
  // A click elsewhere is enough to be rid of it.
  await dialog.getByRole('heading').first().click()
  await expect(message).toHaveCount(0)
})

test('a field filled by a suggestion no longer asks to be filled', async ({ page, nb }) => {
  await page.route('**/topics/suggest', (route) =>
    route.fulfill({
      json: { corrected_title: '', description: 'Filled in', level: 'A2', model: 'test' },
    }),
  )
  await page.goto(`${nb.base}/topics`)
  await page.locator('.notebook-heading .notebook-add-button').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[name=title]').fill('Tenses')
  await dialog.getByRole('button', { name: en.common.add, exact: true }).click()
  await expect(page.locator('.field-message')).toHaveText(en.fieldMessage.required)
  await dialog.getByRole('button', { name: en.library.wordSuggestion, exact: true }).click()
  await expect(dialog.locator('[name=description]')).toHaveValue('Filled in')
  await expect(page.locator('.field-message')).toHaveCount(0)
})
