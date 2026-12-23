import { en, expect, locale, test } from './notebook'

// How the pages of a notebook look and behave: journal, today and the shared layout.

test('study journal keeps daily details first, a wide chart and all periods visible on mobile', async ({
  page,
  nb,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.addInitScript(() => localStorage.setItem('lingua.uiLang', 'tr'))
  await page.route('**/stats/daily', (route) => route.fulfill({ json: [] }))
  await page.route('**/stats/days/*', (route) =>
    route.fulfill({
      json: {
        day: route.request().url().split('/').at(-1),
        learned: { entries: [] },
        reviewed: { entries: [] },
        practice_modes: [],
      },
    }),
  )
  await page.goto(`${nb.base}/stats`)
  const tr = locale('tr')
  const chart = page.locator('.insights-chart')
  const bars = chart.locator('.insights-bar-day')
  const progress = page.locator('.insights-progress')
  await expect(chart).toBeVisible()
  const today = bars.last()
  const previous = bars.nth(5)
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await expect(today).toHaveCSS('background-color', 'rgba(227, 235, 221, 0.72)')
  await expect(today).toHaveAttribute('tabindex', '0')
  await expect(previous).toHaveAttribute('tabindex', '-1')
  await today.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(previous).toBeFocused()
  await expect(previous).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.insights-day time')).toHaveAttribute(
    'datetime',
    (await previous.getAttribute('data-day'))!,
  )
  await expect(page.locator('.insights-calendar-grid button.is-selected')).toHaveAttribute(
    'aria-label',
    (await previous.getAttribute('aria-label'))!,
  )
  await page.keyboard.press('ArrowRight')
  await expect(today).toBeFocused()
  await expect(today).toHaveAttribute('aria-pressed', 'true')

  const barWidth = (await today.boundingBox())!.width
  await today.hover({ position: { x: Math.floor(barWidth) - 2, y: 40 } })
  const tip = chart.locator('.insights-chart-tooltip')
  await expect(tip).toHaveText((await today.getAttribute('aria-label'))!)
  await expect(tip).toContainText('0 öğrenilen, 0 tekrar edilen, 0 çalışma.')
  const chartRect = (await chart.boundingBox())!
  const barRect = (await today.boundingBox())!
  const tipRect = (await tip.boundingBox())!
  expect(tipRect.x).toBeGreaterThanOrEqual(chartRect.x)
  expect(tipRect.x + tipRect.width).toBeLessThan(barRect.x + barRect.width - 2)
  expect(tipRect.y + tipRect.height).toBeLessThanOrEqual(chartRect.y + chartRect.height)
  await previous.click()
  await expect(previous).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.insights-day time')).toHaveAttribute(
    'datetime',
    (await previous.getAttribute('data-day'))!,
  )
  await expect(page.getByRole('heading', { name: tr.insights.restDay, exact: true })).toBeVisible()
  const calendarHeight = (await page.locator('.insights-calendar').boundingBox())!.height
  await page.locator('.insights-calendar-grid button').filter({ hasText: /^1$/ }).click()
  await page.getByRole('button', { name: tr.insights.prevDay, exact: true }).click()
  const selectedDay = await page.locator('.insights-day time').getAttribute('datetime')
  const selectedDate = new Date(`${selectedDay}T12:00:00`)
  await expect(page.locator('.insights-month-nav h3')).toHaveText(
    selectedDate.toLocaleDateString('tr', { month: 'long', year: 'numeric' }),
  )
  await expect(page.locator('.insights-calendar-grid button.is-selected')).toHaveText(
    String(selectedDate.getDate()),
  )
  expect((await page.locator('.insights-calendar').boundingBox())!.height).toBe(calendarHeight)
  for (const days of [7, 30, 90]) {
    await page
      .getByRole('button', { name: tr.insights.days.replace('{{n}}', String(days)), exact: true })
      .click()
    const chartBox = (await chart.boundingBox())!
    const progressBox = (await progress.boundingBox())!
    expect(chartBox.width).toBeGreaterThan(progressBox.width)
    expect(chartBox.x + chartBox.width).toBeLessThanOrEqual(progressBox.x)
    expect(Math.abs(chartBox.y - progressBox.y)).toBeLessThan(2)
    expect(chartBox.height).toBeCloseTo(progressBox.height, 0)
    expect(chartBox.height).toBeCloseTo(chartRect.height, 0)
    expect((await page.locator('.insights-day').boundingBox())!.height).toBeCloseTo(
      calendarHeight,
      0,
    )
    const detailsBox = (await page.locator('.insights-lower').boundingBox())!
    expect(chartBox.y - detailsBox.y - detailsBox.height).toBeGreaterThanOrEqual(20)
    expect(chartBox.y - detailsBox.y - detailsBox.height).toBeLessThanOrEqual(30)
    await expect(bars).toHaveCount(days)
    await expect(chart.locator('.insights-bar-pair i')).toHaveCount(0)
    await expect(chart.locator('.insights-chart-scale span')).toHaveText(['1', '0'])
    await expect(chart.locator('.insights-chart-scale')).toHaveCSS(
      'font-variant-numeric',
      'lining-nums tabular-nums',
    )
    await expect(
      chart.getByText('Bu dönemde henüz çalışma kaydı yok.', { exact: true }),
    ).toHaveCount(0)
    const visibleLabels = bars.locator('.insights-bar-label:not(:empty)')
    if (days === 7) await expect(visibleLabels).toHaveCount(7)
    if (days === 30) {
      await expect(visibleLabels).toHaveCount(7)
      await expect(bars.last().locator('.insights-bar-label')).not.toBeEmpty()
    }
    if (days === 90) {
      const labeledDays = await visibleLabels.evaluateAll((labels) =>
        labels.map((label) => label.parentElement?.dataset.day),
      )
      expect(labeledDays.length).toBeGreaterThanOrEqual(2)
      expect(labeledDays.every((day) => day?.endsWith('-01'))).toBeTruthy()
    }
    const range = (await page.locator('.insights-segments').boundingBox())!
    const toolbar = (await page.locator('.insights-toolbar').boundingBox())!
    expect(Math.abs(range.x + range.width - toolbar.x - toolbar.width)).toBeLessThan(2)
  }
  await expect(page.locator('.insights-metrics strong').first()).toHaveCSS(
    'font-variant-numeric',
    'lining-nums tabular-nums',
  )
  await page.setViewportSize({ width: 390, height: 844 })
  const chartBox = (await chart.boundingBox())!
  const progressBox = (await progress.boundingBox())!
  expect(progressBox.y).toBeGreaterThanOrEqual(chartBox.y + chartBox.height)
  const detailsBox = (await page.locator('.insights-lower').boundingBox())!
  expect(detailsBox.y + detailsBox.height).toBeLessThan(chartBox.y)
  // An empty day takes one line on a phone.
  await expect(page.getByText(tr.insights.emptyDay, { exact: true })).toBeVisible()
  await expect(page.locator('.insights-day .notebook-message-art')).toBeHidden()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy()

  // A record outside seven days populates the longer period without moving the graph.
  await page.unroute('**/stats/daily')
  const olderDay = await page.evaluate(() => {
    const date = new Date()
    date.setDate(date.getDate() - 10)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  })
  await page.route('**/stats/daily', (route) =>
    route.fulfill({ json: [{ day: olderDay, learned: 4, reviewed: 0, practiced: 0 }] }),
  )
  await page.reload()
  await expect(bars).toHaveCount(7)
  await expect(chart.locator('.insights-bar-pair i')).toHaveCount(0)
  const emptyHeight = (await chart.boundingBox())!.height
  await page
    .getByRole('button', { name: tr.insights.days.replace('{{n}}', '30'), exact: true })
    .click()
  await expect(bars).toHaveCount(30)
  await expect(chart.locator('.insights-bar-pair i')).toHaveCount(1)
  expect((await chart.boundingBox())!.height).toBeCloseTo(emptyHeight, 0)

  // Older activity survives even when its stable entry identity is unavailable.
  const day = await page.evaluate(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  await page.unroute('**/stats/daily')
  const yesterday = await page.evaluate(() => {
    const now = new Date()
    now.setDate(now.getDate() - 1)
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  await page.route('**/stats/daily', (route) =>
    route.fulfill({
      json: [
        { day, learned: 4, reviewed: 0, practiced: 0 },
        { day: yesterday, learned: 4, reviewed: 0, practiced: 0 },
      ],
    }),
  )
  await page.reload()
  await expect(page.locator('.journal-history-note')).toHaveText(
    tr.insights.unavailableEntries.replace('{{n}}', '4'),
  )
  await expect(page.getByRole('heading', { name: tr.insights.restDay, exact: true })).toHaveCount(0)
  await expect(page.locator('.insights-word-groups .journal-count').first()).toHaveText('4')
  const bar = page.locator('.insights-bar-day').last()
  const barBox = (await bar.boundingBox())!
  const valueBox = (await bar.locator('.insights-bar-pair .learned').boundingBox())!
  expect(Math.abs(barBox.x + barBox.width / 2 - valueBox.x - valueBox.width / 2)).toBeLessThan(1)
  for (const days of [30, 90]) {
    await page
      .getByRole('button', { name: tr.insights.days.replace('{{n}}', String(days)), exact: true })
      .click()
    await expect(page.locator('.insights-bar-day')).toHaveCount(days)
    expect(
      await page
        .locator('.insights-chart-scroll')
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1)
  }
  const previousBar = page.locator('.insights-bar-day').nth(88)
  await previousBar.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const chartTop = (await chart.boundingBox())!.y
  await previousBar.click()
  await expect(previousBar).toHaveAttribute('aria-pressed', 'true')
  expect((await chart.boundingBox())!.y).toBeCloseTo(chartTop, 0)
})

test('review cards present a start action without a scheduled date', async ({ page, nb }) => {
  const reviewDate = '2024-11-22'
  const word = {
    id: 81,
    name: 'Review word',
    detail: 'Example meaning',
    level: 'A2',
    next_review_date: reviewDate,
  }
  const topic = {
    id: 91,
    name: 'Review topic',
    detail: 'Example explanation',
    level: 'B1',
    next_review_date: reviewDate,
  }
  const nothing = { total: 0, first: null }
  await page.route('**/agenda', (route) =>
    route.fulfill({
      json: {
        word_review: { total: 2, first: word },
        topic_review: { total: 2, first: topic },
        word_learning: nothing,
        topic_learning: nothing,
      },
    }),
  )
  await page.goto(`${nb.base}/today`)
  for (const [group, item] of [
    ['word', word],
    ['topic', topic],
  ] as const) {
    const section = page
      .locator('.today-agenda-section')
      .filter({ has: page.locator(`#today-${group}_review`) })
    const action = { name: `${en.todayAgenda.repeat}: ${item.name}`, exact: true }
    const card = section.locator('.today-entry-card')
    await expect(card.getByRole('link', action)).toBeVisible()
    await expect(card.getByRole('button')).toHaveCount(0)
    await expect(section.getByRole('link', { name: en.todayAgenda.showAll })).toHaveAttribute(
      'href',
      new RegExp(`/study/${group === 'word' ? 'vocabulary' : 'topics'}\\?mode=review$`),
    )
    await expect(card.locator('time')).toHaveCount(0)
  }

  await page.route('**/api/**/words?**', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            ...word,
            term: word.name,
            primary_meaning: word.detail,
            part_of_speech: 'noun',
            labels: [],
          },
        ],
        total: 1,
        page: 1,
        total_pages: 1,
      },
    }),
  )
  await page.route('**/api/**/topics?**', (route) =>
    route.fulfill({
      json: {
        items: [{ ...topic, title: topic.name, description: topic.detail, labels: [] }],
        total: 1,
        page: 1,
        total_pages: 1,
      },
    }),
  )
  for (const [mode, item] of [
    ['vocabulary', word],
    ['topics', topic],
  ] as const) {
    await page.goto(`${nb.base}/study/${mode}?mode=review`)
    const card = page.locator('.study-picker-fiche')
    await expect(
      card.getByRole('button', { name: `${en.todayAgenda.repeat}: ${item.name}`, exact: true }),
    ).toBeVisible()
    await expect(card.getByRole('button')).toHaveCount(1)
    await expect(card.locator('time')).toHaveCount(0)
  }
})

test('today keeps adding on top and says plainly when nothing is waiting', async ({ page, nb }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/agenda', (route) =>
    route.fulfill({
      json: Object.fromEntries(
        ['word_review', 'topic_review', 'word_learning', 'topic_learning'].map((group) => [
          group,
          { total: 0, first: null },
        ]),
      ),
    }),
  )
  await page.goto(`${nb.base}/today`)
  const quick = page.locator('.desk-quick')
  await expect(quick).toBeVisible()
  expect((await quick.boundingBox())!.y).toBeLessThan(600)
  const start = page.locator('.today-start')
  await expect(start.getByRole('heading')).toHaveText(en.desk.idleTitle)
  await expect(start.getByRole('link', { name: en.desk.idleAction })).toHaveAttribute(
    'href',
    /\/study\/vocabulary\?mode=learn$/,
  )
  await expect(page.locator('.today-agenda-group')).toHaveCount(0)
})

test('today starts with the oldest promise: reviews first, then new material', async ({
  page,
  nb,
}) => {
  const nothing = { total: 0, first: null }
  const entry = (id: number, name: string) => ({
    id,
    name,
    detail: '',
    level: null,
    next_review_date: null,
  })
  const agenda = {
    word_review: nothing,
    topic_review: { total: 2, first: entry(7, 'Due topic') },
    word_learning: { total: 3, first: entry(5, 'fresh word') },
    topic_learning: nothing,
  }
  let failing = true
  await page.route('**/agenda', (route) =>
    failing ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: agenda }),
  )
  await page.goto(`${nb.base}/today`)
  const start = page.locator('.today-start')
  await expect(start.getByRole('button', { name: en.insights.retry })).toBeVisible({
    timeout: 15000,
  })
  failing = false
  await start.getByRole('button', { name: en.insights.retry }).click()
  await expect(start).toContainText('Due topic')
  await expect(start.locator('.is-review strong')).toHaveText('2')
  await expect(start.locator('.is-learning strong')).toHaveText('3')
  await expect(start.getByRole('link', { name: en.desk.start, exact: true })).toHaveAttribute(
    'href',
    /\/study\/topics\?mode=review&topic=7$/,
  )
  await expect(page.locator('.today-agenda-section.is-empty')).toHaveCount(2)
  agenda.topic_review = nothing as typeof agenda.topic_review
  await page.reload()
  await expect(start.getByRole('link', { name: en.desk.start, exact: true })).toHaveAttribute(
    'href',
    /\/study\/vocabulary\?mode=learn&word=5$/,
  )
  await expect(page.locator('.today-agenda-group.is-review')).toContainText(
    en.todayAgenda.none_review,
  )
})

test('today opens matching study lists and shares a safe quick-add panel on desktop and mobile', async ({
  page,
  nb,
}) => {
  const url = nb.base
  for (const term of ['queued word one', 'queued word two', 'new word']) {
    const word = await nb.addWord(term, 'Anlam')
    if (term.startsWith('queued'))
      await nb.put(`${nb.api}/words/${word.id}/status`, { status: 'learning' })
  }
  const queued = await nb.addTopic('queued topic', 'Konu açıklaması')
  await nb.put(`${nb.api}/topics/${queued.id}/status`, { status: 'learning' })
  await nb.addTopic('new topic', 'Konu açıklaması')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(url + '/today')
  const count = (group: string) =>
    page.locator(`[aria-labelledby="today-${group}"] .today-agenda-count`)
  await expect(page.locator('.today-agenda-group.is-review')).toContainText(
    en.todayAgenda.none_review,
  )
  for (const [group, route, total] of [
    ['word_learning', 'vocabulary', 2],
    ['topic_learning', 'topics', 1],
  ] as const) {
    await expect(count(group)).toHaveText(String(total))
    await page
      .locator(`[aria-labelledby="today-${group}"]`)
      .getByRole('link', { name: en.todayAgenda.showAll })
      .click()
    await expect(page).toHaveURL(url + `/study/${route}?mode=learn&filter=due`)
    await expect(page.locator('.study-picker-fiche')).toHaveCount(total)
    const pending = page.getByRole('button', {
      name: en.quickAdd.pending.replace('{{count}}', String(total)),
    })
    await expect(pending).toBeVisible()
    await page.reload()
    await expect(pending).toHaveAttribute('aria-pressed', 'true')
    await pending.click()
    await expect(page.locator('.study-picker-fiche')).toHaveCount(total + 1)
    await page.getByRole('link', { name: en.quickAdd.backToday, exact: true }).click()
    await expect(page).toHaveURL(url + '/today')
  }
  const frontCard = page.locator('[aria-labelledby="today-word_learning"] .today-entry-card')
  await expect(frontCard.locator('.today-entry-action')).toHaveAttribute(
    'href',
    /mode=learn&word=\d+$/,
  )
  await frontCard.click({ position: { x: 30, y: 30 } })
  await expect(page).toHaveURL(/\/study\/vocabulary\?mode=learn&word=\d+$/)
  await page.getByRole('link', { name: en.quickAdd.backToday, exact: true }).click()
  await expect(page).toHaveURL(url + '/today')
  const wordButton = page.locator('.desk-quick button').first()
  await wordButton.click()
  const dialog = page.getByRole('dialog')
  const first = dialog.locator('[data-quick-add-first]')
  const meaning = dialog.locator('form input[required]').nth(1)
  await expect(first).toBeFocused()
  await expect(dialog.locator('.quick-add-more')).not.toHaveAttribute('open', '')
  await first.fill('quick capture word')
  await meaning.fill('Hızlı ekleme')
  // Always in sight, without opening the other fields.
  await dialog.getByRole('checkbox', { name: en.words.fields.startLearning }).check()
  await meaning.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(wordButton).toBeFocused()
  await expect(page).toHaveURL(url + '/today')
  await expect(count('word_learning')).toHaveText('3')
  const toast = page
    .locator('.operation-notification-card')
    .filter({ hasText: 'quick capture word' })
  await expect(toast).toBeVisible()
  await expect(toast.getByRole('button', { name: en.languages.undo })).toHaveCount(0)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.desk-quick button').nth(1).click()
  await expect(first).toBeFocused()
  await expect
    .poll(async () => {
      const box = (await dialog.boundingBox())!
      return box.y + box.height
    })
    .toBeCloseTo(844, 0)
  const bounds = (await dialog.boundingBox())!
  expect(bounds.y).toBeGreaterThan(0)
  const close = dialog.getByRole('button', { name: en.common.close, exact: true })
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('button', { name: en.common.add, exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await first.fill('quick topic one')
  await dialog.locator('textarea[required]').fill('İlk açıklama')
  await dialog.getByRole('button', { name: en.common.add, exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.locator('.desk-quick button').nth(1).click()
  await expect(first).toBeFocused()
  await expect(first).toHaveValue('')
  await expect(dialog.locator('textarea[required]')).toHaveValue('')
  await first.fill('quick topic two')
  await dialog.locator('textarea[required]').fill('İkinci açıklama')
  await dialog.getByRole('button', { name: en.common.add, exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(url + '/today')
  const topics = await nb.get(`${nb.api}/topics/export`)
  expect(topics.map((topic: { title: string }) => topic.title)).toEqual(
    expect.arrayContaining(['quick topic one', 'quick topic two']),
  )
})

test('notebook overview pages and agenda links share the responsive layout', async ({
  page,
  nb,
}) => {
  const path = nb.base
  const label = await nb.post(`${nb.api}/labels?scope=topic`, { name: 'b' })
  for (let i = 0; i < 16; i++) {
    await nb.addWord(`Test word ${i}`, 'Anlam', {
      level: 'A2',
      part_of_speech: 'noun',
      phonetic: '/wɜːd/',
    })
    await nb.addTopic(`Test topic ${i}`, 'Örnek açıklama.', { level: 'B2', label_ids: [label.id] })
  }
  await page.addInitScript(() => {
    localStorage.setItem('lingua.uiLang', 'tr')
    Object.defineProperty(speechSynthesis, 'getVoices', {
      value: () => [{ lang: 'en-US', name: 'Test English', default: true }],
    })
  })
  await page.route('**/stats/daily', (route) => route.fulfill({ json: [] }))
  const agendaTotals = { word_review: 3, topic_review: 2, word_learning: 17, topic_learning: 1 }
  await page.route('**/agenda', (route) =>
    route.fulfill({
      json: Object.fromEntries(
        Object.entries(agendaTotals).map(([group, total]) => [
          group,
          {
            total,
            first: {
              id: 1,
              name: group,
              detail: 'Uzun bir örnek açıklama. '.repeat(9),
              level: 'A2',
              next_review_date: null,
            },
          },
        ]),
      ),
    }),
  )
  const noOverflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`${path}/today`)
    await expect(page.locator('.today-week-empty')).toHaveText('Bu hafta henüz çalışma kaydı yok.')
    await expect(page.locator('.desk-week')).toHaveCount(0)
    await expect(page.locator('.today-week-strip .is-today')).toHaveCount(1)
    const preview = page.locator('.today-agenda-section .today-entry-card').first()
    await expect(preview).toHaveCSS('text-align', 'start')
    expect((await preview.boundingBox())!.height).toBeGreaterThanOrEqual(160)
    expect((await preview.boundingBox())!.height).toBeLessThanOrEqual(180)
    const todayTitles = page.locator('.today-agenda-group h2, .today-week-heading h2')
    await expect(todayTitles.first()).toHaveCSS('font-size', width <= 760 ? '24px' : '28px')
    expect(
      await todayTitles.evaluateAll((elements) =>
        elements.every((el) => getComputedStyle(el, '::before').content === 'none'),
      ),
    ).toBeTruthy()
    const subheading = page.locator('#today-word_review')
    await expect(subheading).toHaveCSS('font-weight', '600')
    await expect(subheading).toHaveCSS('font-size', '16px')
    expect(await subheading.evaluate((el) => getComputedStyle(el, '::after').content)).toBe('none')
    await expect(page.locator('.today-agenda').first()).toHaveCSS('margin-top', '16px')
    await expect(page.locator('.today-agenda-section > header').first()).toHaveCSS(
      'margin-bottom',
      '12px',
    )

    const step = width === 1440 ? 6 : 5
    for (const [group, total] of Object.entries(agendaTotals)) {
      const section = page.locator(`.today-agenda-section[aria-labelledby="today-${group}"]`)
      const stack = Math.min(total - 1, 2)
      const deck = section.locator('.deck')
      await expect(section.locator('.today-agenda-count')).toHaveText(String(total))
      await expect(deck).toHaveAttribute('data-stack', String(stack))
      const layers = await deck.evaluate((el) => {
        const front = getComputedStyle(el.querySelector('.today-entry-card')!)
        return ['::before', '::after'].map((pseudo) => {
          const style = getComputedStyle(el, pseudo)
          return style.content === 'none'
            ? null
            : {
                transform: style.transform,
                sameSize: style.width === front.width && style.height === front.height,
                sameRadius: style.borderRadius === front.borderRadius,
                pointerEvents: style.pointerEvents,
              }
        })
      })
      expect(layers).toEqual(
        [step, 2 * step].map((offset, index) =>
          index < stack
            ? {
                transform: `matrix(1, 0, 0, 1, ${offset}, ${offset})`,
                sameSize: true,
                sameRadius: true,
                pointerEvents: 'none',
              }
            : null,
        ),
      )
    }
    const reviewDeck = page.locator(
      '.today-agenda-section[aria-labelledby="today-word_review"] .deck',
    )
    await reviewDeck.hover()
    const transform = (pseudo: string) =>
      reviewDeck.evaluate((el, part) => getComputedStyle(el, part).transform, pseudo)
    if (width === 1440) {
      await expect(reviewDeck.locator('.today-entry-card')).toHaveCSS(
        'transform',
        'matrix(1, 0, 0, 1, 0, -3)',
      )
      await expect.poll(() => transform('::before')).toBe('matrix(1, 0, 0, 1, 8, 8)')
      await expect.poll(() => transform('::after')).toBe('matrix(1, 0, 0, 1, 16, 16)')
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(reviewDeck.locator('.today-entry-card')).toHaveCSS('transform', 'none')
      await expect.poll(() => transform('::after')).toBe('matrix(1, 0, 0, 1, 12, 12)')
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    } else {
      await expect(reviewDeck.locator('.today-entry-card')).toHaveCSS('transform', 'none')
      expect(await transform('::after')).toBe('matrix(1, 0, 0, 1, 10, 10)')
    }
    await page.mouse.move(1, 1)
    expect(await noOverflow()).toBeTruthy()
    await expect(
      page.locator('.today-agenda-section[aria-labelledby="today-word_learning"] .today-show-all'),
    ).toHaveAttribute('href', `${path}/study/vocabulary?mode=learn&filter=due`)
    await expect(
      page.locator('.today-agenda-section[aria-labelledby="today-topic_review"] .today-show-all'),
    ).toHaveAttribute('href', `${path}/study/topics?mode=review`)

    const studyDesign = new Map<string, { search: string; card: string }>()
    const searchDesign = (el: Element) => {
      const {
        height,
        font,
        borderBottomColor,
        borderBottomWidth,
        borderRadius,
        backgroundColor,
        padding,
      } = getComputedStyle(el)
      return JSON.stringify([
        height,
        font,
        borderBottomColor,
        borderBottomWidth,
        borderRadius,
        backgroundColor,
        padding,
      ])
    }
    const cardDesign = (el: Element) => {
      const { borderRadius, boxShadow, backgroundColor, padding } = getComputedStyle(el)
      return JSON.stringify([borderRadius, boxShadow, backgroundColor, padding])
    }
    for (const [route, mode] of [
      ['words', 'vocabulary'],
      ['topics', 'topics'],
    ]) {
      await page.goto(`${path}/study/${mode}?mode=learn`)
      const search = page.getByRole('searchbox')
      const unfocused = await search.evaluate(searchDesign)
      await search.click()
      await expect(search).toBeFocused()
      // The line under a search box keeps its look when the box is chosen.
      expect(await search.evaluate(searchDesign)).toBe(unfocused)
      await search.blur()
      expect(await search.evaluate(searchDesign)).toBe(unfocused)
      studyDesign.set(route, {
        search: unfocused,
        card: await page.locator('.study-picker-fiche').first().evaluate(cardDesign),
      })
    }
    const headings: object[] = []
    for (const route of ['words', 'topics', 'stats', 'study']) {
      await page.goto(`${path}/${route}`)
      const heading = page.locator('.notebook-page-heading h1')
      await expect(heading).toBeVisible()
      headings.push(
        await heading.evaluate((el) => {
          const { x, y } = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          return { x, y, size: style.fontSize, color: style.color }
        }),
      )
      expect(await noOverflow(), `${route} @ ${width}`).toBeTruthy()
      if (route === 'words' || route === 'topics') {
        const search = page.locator('.notebook-list-toolbar input')
        await expect(search).toHaveCSS('height', '44px')
        await expect(search).toHaveCSS('border-radius', '0px')
        await expect(search).toHaveCSS('border-top-width', '0px')
        await expect(search).toHaveCSS('border-bottom-width', '1px')
        await expect(search).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
        await search.blur()
        expect(await search.evaluate(searchDesign)).toBe(studyDesign.get(route)!.search)
        await search.click()
        await expect(search).toBeFocused()
        await search.blur()
        expect(await search.evaluate(searchDesign)).toBe(studyDesign.get(route)!.search)
        const cards = page.locator('.notebook-list > li')
        const row = cards.first()
        expect(await row.evaluate(cardDesign)).toBe(studyDesign.get(route)!.card)
        const first = (await row.boundingBox())!
        const second = (await cards.nth(1).boundingBox())!
        expect(first.width).toBeCloseTo(second.width, 0)
        if (width === 1440) {
          expect(first.y).toBeCloseTo(second.y, 0)
          expect(first.height).toBeCloseTo(second.height, 0)
          expect(second.x).toBeGreaterThan(first.x + first.width)
        } else {
          expect(second.y).toBeGreaterThan(first.y + first.height)
        }
        await expect(row.locator('.entry-status-control')).toBeVisible()
        await expect(row.locator('.entry-row-tools button')).toHaveCount(1)
        await row.locator('.entry-row-tools button[aria-expanded]').click()
        await expect(row.locator('.entry-action-popover')).toBeVisible()
        expect(await noOverflow()).toBeTruthy()
        await page.keyboard.press('Escape')
        if (route === 'topics')
          await expect(row.getByText('Örnek açıklama.', { exact: true })).toBeVisible()
        else {
          await expect(row.getByText('Anlam', { exact: true })).toBeVisible()
          await expect(row.getByRole('button', { name: /^Seslendir:/ })).toBeVisible()
        }
        const panel = page.locator('.notebook-detail-panel')
        if (width === 1440) {
          await expect(panel).toHaveCSS('position', 'sticky')
          await expect(panel).toHaveCSS('overflow-y', 'auto')
          // A low window, so that the short list still scrolls.
          const full = page.viewportSize()!
          await page.setViewportSize({ width, height: 420 })
          await page.evaluate(() => window.scrollTo(0, 200))
          await expect.poll(async () => (await panel.boundingBox())?.y).toBe(80)
          await page.evaluate(() => window.scrollTo(0, 0))
          await page.setViewportSize(full)
        } else await expect(panel).toBeHidden()
      } else {
        const titles = page.locator('.notebook-section-title')
        await expect(titles.first()).toHaveCSS(
          'font-size',
          page.viewportSize()!.width <= 760 ? '24px' : '28px',
        )
        expect(
          await titles.evaluateAll((elements) =>
            elements.every((el) => {
              const line = getComputedStyle(el, '::after')
              return (
                line.width === '32px' &&
                line.height === '3px' &&
                getComputedStyle(el, '::before').content === 'none'
              )
            }),
          ),
        ).toBeTruthy()
      }
    }
    expect(headings).toEqual(Array.from({ length: 4 }, () => headings[0]))
  }
})

test('notebook pages use the shared gutters and keep controls within the viewport', async ({
  page,
  nb,
}) => {
  const base = nb.base
  const screens = [
    { path: `${base}/today`, action: '.desk-quick button' },
    { path: `${base}/words`, action: '.notebook-heading .notebook-add-button' },
    { path: `${base}/words?status=learning`, action: '.notebook-filter-menu > button' },
    { path: `${base}/topics`, action: '.notebook-heading .notebook-add-button' },
    { path: `${base}/stats`, action: '.insights-segments button' },
    { path: '/languages', action: '.notebook-library-header .btn-primary' },
    { path: '/settings', action: '.ai-sections button' },
  ]
  for (const width of [2560, 1920, 1440, 320]) {
    await page.setViewportSize({ width, height: 850 })
    for (const { path, action } of screens) {
      await page.goto(path)
      await expect(page.locator('.spread-heading h1')).toBeVisible()
      const pageBounds = (await page.locator('.notebook-spread').boundingBox())!
      const gutter = width >= 1120 ? Math.min(width * 0.073, 144) : 16
      const main = (await page.locator('#main-content').boundingBox())!
      const header = (await page.locator('.notebook-header').boundingBox())!
      expect(main.width, path).toBeCloseTo(Math.min(header.width, 1920), 0)
      expect(main.x, path).toBeCloseTo((header.width - main.width) / 2, 0)
      expect(pageBounds.x, path).toBeCloseTo(main.x + gutter, 0)
      expect(pageBounds.x + pageBounds.width, path).toBeCloseTo(main.x + main.width - gutter, 0)
      const control = page.locator(action).first()
      await expect(control).toBeVisible()
      const bounds = (await control.boundingBox())!
      expect(bounds.x, path).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width, path).toBeLessThanOrEqual(width)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        path,
      ).toBeLessThanOrEqual(1)
    }
  }
})

test('study pages share the same Back position and history search layout', async ({ page, nb }) => {
  test.setTimeout(120000)
  const base = `${nb.base}/study`
  const historyModes = [
    'reading',
    'listening',
    'writing',
    'chat',
    'speaking',
    'shadowing',
    'pronunciation',
  ]
  const studyAccents: Record<string, string> = {
    vocabulary: 'rgb(71, 102, 83)',
    topics: 'rgb(71, 102, 83)',
    reading: 'rgb(58, 91, 110)',
    listening: 'rgb(58, 91, 110)',
    writing: 'rgb(122, 90, 56)',
    chat: 'rgb(122, 90, 56)',
    speaking: 'rgb(122, 90, 56)',
    shadowing: 'rgb(154, 79, 59)',
    pronunciation: 'rgb(154, 79, 59)',
  }
  await page.route('**/reading/history?*', (route) =>
    route.fulfill({
      json: {
        page: 1,
        total_pages: 1,
        items: [
          {
            run_id: 'position',
            title: 'Sample reading',
            finished_at: '2026-11-23T16:00:00Z',
            level: 'A2',
            word_count: 80,
            question_count: 0,
            correct_count: null,
          },
        ],
      },
    }),
  )
  await page.route(/\/(practice|listening)\/history-page\?/, (route) =>
    route.fulfill({
      json: {
        page: 1,
        page_size: 5,
        total: 1,
        items: [
          {
            id: 42,
            title: 'Sample practice',
            updated_at: '2026-11-23T16:00:00Z',
            status: 'completed',
            level: 'A2',
          },
        ],
      },
    }),
  )

  const back = page.getByRole('link', { name: en.common.back, exact: true })
  for (const width of [1920, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`${base}/vocabulary`)
    await expect(back).toBeVisible()
    const expected = (await back.boundingBox())!
    for (const mode of ['vocabulary', 'topics', ...historyModes]) {
      const modeUrl = `${base}/${mode}`
      await page.goto(modeUrl)
      await expect(back).toHaveAttribute('href', base)
      await expect(page.locator('.study-page-heading h1')).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        mode,
      ).toBeLessThanOrEqual(width)
      const modeBack = (await back.boundingBox())!
      const content = (await page.locator('.study-preparation').boundingBox())!
      const gutter = width === 1920 ? width * 0.073 : Math.max(16, Math.min(width * 0.05, 20))
      const main = (await page.locator('#main-content').boundingBox())!
      expect(main.width, mode).toBeGreaterThanOrEqual(width - 16)
      expect(content.x, mode).toBeCloseTo(main.x + gutter, 0)
      expect(content.x + content.width, mode).toBeCloseTo(main.x + main.width - gutter, 0)
      expect(Math.abs(modeBack.x - expected.x), mode).toBeLessThanOrEqual(1)
      expect(Math.abs(modeBack.y - expected.y), mode).toBeLessThanOrEqual(1)
      if (width === 1920) {
        await expect(page.locator('.desk-content')).toHaveCSS('accent-color', studyAccents[mode])
        await expect(page.locator('.study-page-icon')).toHaveCSS('color', studyAccents[mode])
        if (historyModes.includes(mode))
          await expect(page.locator('.study-preparation footer .btn-primary')).toHaveCSS(
            'background-color',
            studyAccents[mode],
          )
        if (mode === 'reading')
          await expect(page.locator('.reading-lengths .segmented-indicator')).toHaveCSS(
            'border-top-color',
            'rgb(86, 120, 140)',
          )
      }
      if (mode === 'topics') {
        const row = page.locator('.study-search-row')
        const search = (await row.getByRole('searchbox').boundingBox())!
        const filter = (await row.getByRole('combobox').boundingBox())!
        const activity = (await row.locator('.study-activity-filters').boundingBox())!
        const bounds = (await row.boundingBox())!
        if (width === 1920) {
          expect(Math.abs(filter.x - search.x - search.width - 24)).toBeLessThanOrEqual(1)
          expect(
            Math.abs(activity.x + activity.width - bounds.x - bounds.width),
          ).toBeLessThanOrEqual(1)
        } else {
          expect(Math.abs(search.width - bounds.width)).toBeLessThanOrEqual(1)
          expect(filter.y).toBeGreaterThan(search.y + search.height)
          expect(activity.y).toBeGreaterThan(filter.y + filter.height)
        }
      }
      if (!historyModes.includes(mode)) continue
      if (mode === 'reading' && width !== 320)
        await page.screenshot({
          path: `../output/playwright/reading-preparation-${width === 1920 ? 'desktop' : 'mobile'}.png`,
          fullPage: width === 1920,
          animations: 'disabled',
        })

      const historyUrl = `${modeUrl}/history`
      await page.locator(`a[href="${historyUrl}"]`).click()
      await expect(back).toHaveAttribute('href', modeUrl)
      const historyBack = (await back.boundingBox())!
      const history = (await page.locator('.reading-history-page').boundingBox())!
      const historyMain = (await page.locator('#main-content').boundingBox())!
      expect(history.x + history.width, mode).toBeCloseTo(
        historyMain.x + historyMain.width - gutter,
        0,
      )
      expect(Math.abs(historyBack.x - expected.x), mode).toBeLessThanOrEqual(1)
      expect(Math.abs(historyBack.y - expected.y), mode).toBeLessThanOrEqual(1)

      const row = page.locator('.study-history-search-row')
      const search = row.getByRole('searchbox')
      await expect(search).toBeVisible()
      if (width === 1920)
        await expect(page.locator('.study-history-day h2 time').first()).toHaveCSS(
          'color',
          studyAccents[mode],
        )
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        mode,
      ).toBeLessThanOrEqual(width)
      const searchBox = (await search.boundingBox())!
      const rowBox = (await row.boundingBox())!
      const options = row.locator('.study-search-options')
      const optionBox = (await options.boundingBox())!
      expect(Math.abs(optionBox.x + optionBox.width - rowBox.x - rowBox.width)).toBeLessThanOrEqual(
        1,
      )
      if (width === 1920) {
        expect(Math.abs(optionBox.x - searchBox.x - searchBox.width - 24)).toBeLessThanOrEqual(1)
      } else {
        expect(optionBox.y).toBeGreaterThan(searchBox.y + searchBox.height)
      }
      if (mode === 'reading' && width !== 320)
        await page.screenshot({
          path: `../output/playwright/study-history-${width === 1920 ? 'desktop' : 'mobile'}.png`,
          fullPage: width === 1920,
          animations: 'disabled',
        })
      await back.click()
      await expect(page).toHaveURL(modeUrl)
      await back.click()
      await expect(page).toHaveURL(base)
    }
  }
})
