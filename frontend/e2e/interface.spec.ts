import { accountMenu, changeLanguage, withDeviceVoice } from './helpers'
import type { Page } from '@playwright/test'
import { en, expect, test } from './notebook'

const back = async (page: Page, url: RegExp) => {
  await page.goBack()
  await expect(page).toHaveURL(url)
}

test('signing out asks before unsaved text is lost', async ({ page, nb }) => {
  await page.goto(`${nb.base}/words`)
  await page.locator('.notebook-add-button').first().click()
  const form = page.getByRole('dialog')
  await form.locator('input').first().fill('unsaved')
  // The dialog covers the header; the menu is still reachable from the keyboard of an assistive tool.
  const signOut = async () => {
    await page.locator('.account-trigger').evaluate((button: HTMLElement) => button.click())
    await page
      .locator('.account-menu')
      .getByRole('button', { name: en.account.signOut, includeHidden: true })
      .evaluate((button: HTMLElement) => button.click())
  }
  await signOut()
  await page.getByRole('button', { name: en.library.wordKeepEditing, exact: true }).click()
  await expect(form.locator('input').first()).toHaveValue('unsaved')
  await signOut()
  await page.getByRole('button', { name: en.library.wordDiscard, exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('a word list that cannot load says so and can be retried', async ({ page, nb }) => {
  await nb.addWord('journey', 'yolculuk')
  await page.route('**/words?*', (route) => route.fulfill({ status: 500, json: {} }))
  await page.goto(`${nb.base}/words`)
  await expect(page.getByRole('alert')).toContainText(en.desk.loadError, { timeout: 20000 })
  await expect(page.getByText(en.words.resultCount.replace('{{n}}', '0'))).toHaveCount(0)
  await page.unroute('**/words?*')
  await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(page.locator('.notebook-list')).toContainText('journey')
})

test('filters leave one step in history and turning a page returns to its start', async ({
  page,
  nb,
}) => {
  await Promise.all(
    Array.from({ length: 14 }, (_, i) => nb.addWord(`word ${i}`, `anlam ${i}`, { level: 'B1' })),
  )
  await page.goto(`${nb.base}/today`)
  await page.locator('.desk-navigation').getByRole('link', { name: 'Words' }).click()
  await page.locator('.notebook-filter-menu > button').click()
  const filters = page.getByRole('group', { name: en.words.filters })
  await filters.getByRole('button', { name: 'B1', exact: true }).click()
  await filters.getByRole('button', { name: 'B2', exact: true }).click()
  await expect(page).toHaveURL(/B2/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.notebook-list > li')).toHaveCount(10)

  // The word on the right stays until the next one is there; no hint flashes in between.
  await page.route('**/words/*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300))
    await route.continue()
  })
  await page.evaluate((hint) => {
    const seen = ((window as unknown as { hints: number }).hints = 0)
    new MutationObserver(() => {
      if (document.querySelector('.notebook-detail-panel')?.textContent?.includes(hint))
        (window as unknown as { hints: number }).hints = seen + 1
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  }, en.notebook.selectHint)
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.getByRole('button', { name: en.words.nextPage }).click()
  await expect(page.locator('.notebook-list > li')).toHaveCount(4)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  const first = await page.locator('.notebook-list .notebook-row-term > span').first().textContent()
  await expect(page.locator('.notebook-detail-panel h2').first()).toHaveText(first!)
  expect(await page.evaluate(() => (window as unknown as { hints: number }).hints)).toBe(0)
  await expect(page.locator('.notebook-list')).toBeFocused()
  await back(page, /B2/)
  await expect(page.locator('.notebook-list > li')).toHaveCount(10)
  await back(page, /\/today$/)
})

test('menus stay above the phone navigation, answer arrow keys and return focus', async ({
  page,
  nb,
}) => {
  await Promise.all(Array.from({ length: 6 }, (_, i) => nb.addWord(`word ${i}`, `anlam ${i}`)))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${nb.base}/words`)
  // Editing and deleting wait on the page of the word itself.
  await expect(page.locator('.entry-status-control')).toHaveCount(6)
  await expect(page.locator('.entry-row-tools')).toHaveCount(0)
  const triggers = page.locator('.entry-status-control')
  for (let i = 0; i < 6; i++) {
    const trigger = triggers.nth(i)
    await trigger.click()
    const last = page.locator('.menu-panel .menu-option').last()
    expect(
      await last.evaluate((option) => {
        const box = option.getBoundingClientRect()
        return option.contains(
          document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
        )
      }),
    ).toBe(true)
    await page.keyboard.press('ArrowUp')
    await expect(last).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }

  const filter = page.locator('.notebook-filter-menu > button')
  await filter.click()
  const order = page.getByRole('button', { name: en.words.sortOptions.term_asc, exact: true })
  await order.click()
  await expect(order).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/sort=term_asc/)
  await page.keyboard.press('Escape')
  await expect(filter).toBeFocused()
})

test('the header keeps its place between short and long pages and behind a dialog', async ({
  page,
  nb,
}) => {
  await Promise.all(Array.from({ length: 10 }, (_, i) => nb.addWord(`word ${i}`, `anlam ${i}`)))
  const place = () =>
    page
      .locator('.notebook-brand')
      .first()
      .evaluate((brand) => Math.round(brand.getBoundingClientRect().x))
  await page.goto('/languages')
  await expect(page.locator('.notebook-brand').first()).toBeVisible()
  const start = await place()
  await page.goto(`${nb.base}/words`)
  await expect(page.locator('.notebook-list > li')).toHaveCount(10)
  expect(await place()).toBe(start)
  await page.locator('.notebook-add-button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await place()).toBe(start)
})

test('study opens at new material when nothing is due, and keeps a chosen tab', async ({
  page,
  nb,
}) => {
  await nb.startLearning('words', (await nb.addWord('journey', 'yolculuk')).id)
  await page.goto(`${nb.base}/study/vocabulary`)
  await expect(page.locator('.study-picker-fiche')).toContainText('journey')
  await page.goto(`${nb.base}/study/vocabulary?mode=review`)
  await expect(page.getByText(en.studySelection.noDueWords, { exact: true })).toBeVisible()

  await page.route(/\/agenda$/, async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.word_review = { ...body.word_review, total: 1 }
    await route.fulfill({ response, json: body })
  })
  await page.goto(`${nb.base}/study/vocabulary`)
  await expect(page.getByText(en.studySelection.noDueWords, { exact: true })).toBeVisible()
})

test('a filter names itself, leaves with one tap, and a slow status change shows at once', async ({
  page,
  nb,
}) => {
  await nb.addWord('journey', 'yolculuk')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(`${nb.base}/words`)
    const filter = page.locator('.notebook-filter-menu > button')
    const top = (await filter.boundingBox())!.y
    await filter.click()
    await page.locator('.menu-filters').getByRole('button', { name: 'B1', exact: true }).click()
    await expect(page.locator('.message-copy')).toBeVisible()
    // The open menu must not slip from under the pointer.
    expect(Math.abs((await filter.boundingBox())!.y - top)).toBeLessThanOrEqual(1)
    await page.keyboard.press('Escape')
    await page.locator('.notebook-active-filter').filter({ hasText: 'B1' }).click()
    await expect(page.locator('.notebook-active-filters')).toHaveCount(0)
    await expect(page.locator('.notebook-list')).toContainText('journey')
  }

  await page.goto(`${nb.base}/words`)
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/words\/\d+\/status$/, async (route) => {
    await held
    await route.fulfill({ status: 500, json: {} })
  })
  const status = page.locator('.entry-status-control').first()
  await status.click()
  await page
    .locator('.entry-action-popover')
    .getByRole('button', { name: en.learning.learning, exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(status).toHaveAttribute('data-status', 'learning')
  release()
  await expect(page.getByRole('alert')).toContainText(en.desk.saveError)
  await expect(status).toHaveAttribute('data-status', 'new')
})

test('a lesson can be started without scrolling to its end', async ({ page, nb }) => {
  const word = await nb.addWord('counterrevolutionaries', 'karşı devrimciler')
  await nb.startLearning('words', word.id)
  for (const [width, height] of [
    [1440, 800],
    [390, 780],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto(`${nb.base}/study/vocabulary?mode=learn&q=counterrevolutionaries`)
    await page.locator('.study-picker-fiche').last().getByRole('button').click()
    const begin = page.getByRole('button', { name: en.studyFlow.begin, exact: true })
    await expect(begin).toBeEnabled()
    await page.evaluate(() => window.scrollTo(0, 0))
    // Nothing, the phone's bottom navigation included, may cover it.
    await expect
      .poll(() =>
        begin.evaluate((button) => {
          const box = button.getBoundingClientRect()
          return button.contains(
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
          )
        }),
      )
      .toBe(true)
    const title = page.getByRole('heading', { level: 1, name: 'counterrevolutionaries' })
    expect(
      await title.evaluate(
        (heading) => heading.clientHeight / parseFloat(getComputedStyle(heading).lineHeight),
      ),
    ).toBeLessThan(1.5)
  }
})

test('the account menu stays open while the page behind it finishes loading', async ({
  page,
  nb,
}) => {
  await page.goto(nb.base + '/today')
  await expect(
    page.locator('#main-content [data-notebook-ready], .today-start').first(),
  ).toBeVisible()
  // Hold the lazily loaded page back until the menu is open.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/words?*', async (route) => {
    await held
    await route.continue()
  })
  await page.locator('.desk-nav-item[href$="/words"]').click()
  const menu = await accountMenu(page)
  await expect(menu).toBeVisible()
  release()
  await expect(page.getByRole('heading', { level: 1, name: en.nav.words })).toBeVisible()
  await page.waitForTimeout(300)
  await expect(menu).toBeVisible()
  await menu.getByRole('link', { name: en.studio.settings }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.locator('#main-content')).toBeFocused()
})

test('the interface language stands beside the account menu, on a phone inside it', async ({
  page,
  nb,
}) => {
  await page.goto(`${nb.base}/words`)
  const language = page.locator('.ui-language-trigger')
  await page.setViewportSize({ width: 1440, height: 800 })
  await expect(language).toBeVisible()
  const [left, right] = [
    (await language.boundingBox())!,
    (await page.locator('.account-trigger').boundingBox())!,
  ]
  expect(left.x + left.width).toBeLessThanOrEqual(right.x)
  await changeLanguage(page, 'Türkçe')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')

  await page.setViewportSize({ width: 390, height: 800 })
  await expect(language).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await changeLanguage(page, 'English')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('.account-menu .menu-panel')).toHaveCount(0)
})

test('a phone shows only the mark of the app, still named and easy to tap', async ({
  page,
  browser,
  nb,
}) => {
  const home = page.getByRole('link', { name: 'Vocafolio', exact: true })
  const name = page.locator('.notebook-brand-name')
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.goto(`${nb.base}/words`)
  await expect(name).toBeVisible()
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(name).toBeHidden()
  await expect(home).toBeVisible()
  await home.click()
  await expect(page).toHaveURL(/\/languages$/)

  const visitor = await browser.newContext({ viewport: { width: 390, height: 800 } })
  try {
    const signIn = await visitor.newPage()
    await signIn.goto(new URL('/', page.url()).href)
    await expect(signIn.locator('.notebook-brand-name')).toBeVisible()
  } finally {
    await visitor.close()
  }
})

test('what the browser remembered under the old name of the app is kept', async ({ page, nb }) => {
  await page.goto(`${nb.base}/words`)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('lingua.uiLang', 'de')
    localStorage.setItem('lingua.words.pageSize', '20')
  })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  expect(
    await page.evaluate(() => [
      localStorage.getItem('vocafolio.words.pageSize'),
      Object.keys(localStorage).filter((key) => key.startsWith('lingua.')).length,
    ]),
  ).toEqual(['20', 0])
})

test('ruled paper looks the same while it is written on', async ({ page, nb }) => {
  for (const area of ['reading', 'listening', 'shadowing', 'pronunciation']) {
    await page.goto(`${nb.base}/study/${area}`)
    // Two fields of one row stand on the same line.
    if (area === 'pronunciation') {
      const [level, topic] = [
        (await page.locator('.studio-menu-grid .reading-select-trigger').boundingBox())!,
        (await page.locator('.sound-target input').boundingBox())!,
      ]
      expect(topic.y).toBeCloseTo(level.y, 0)
    }
    await page.getByRole('button', { name: en.studio.input.own, exact: true }).click()
    const paper = page.locator('textarea.ruled')
    await paper.fill('A line to read.')
    const look = () =>
      paper.evaluate((element) => {
        const { outlineStyle, boxShadow, backgroundImage, lineHeight } = getComputedStyle(element)
        const { borderColor } = getComputedStyle(element.parentElement!)
        return [outlineStyle, boxShadow, backgroundImage, lineHeight, borderColor]
      })
    await page.getByRole('heading', { level: 1 }).click()
    const resting = await look()
    expect(resting[3]).toBe('38.4px')
    await paper.click()
    await expect(paper).toBeFocused()
    expect(await look()).toEqual(resting)
  }
})

test('a notification fades away and the next one takes its place', async ({ page, nb }) => {
  await page.goto(`${nb.base}/words`)
  for (const term of ['uno', 'due']) {
    await page.locator('.notebook-heading .notebook-add-button').click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('[data-quick-add-first]').fill(term)
    await dialog.locator('form input[required]').nth(1).fill('sayı')
    await dialog.locator('button[type=submit]').click()
    await expect(dialog).toBeHidden()
  }
  const items = page.locator('.fading-item')
  await expect(items.first()).toBeVisible()
  // Leaving lasts a fraction of a second, so it is looked for in every frame.
  await page.waitForFunction(
    () => document.querySelector('.fading-item.is-leaving')?.hasAttribute('inert'),
    undefined,
    { polling: 'raf', timeout: 10_000 },
  )
  await expect(items).toHaveCount(0, { timeout: 10_000 })
})

test('on a phone the account menu holds the settings and signing out', async ({ page, nb }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto(`${nb.base}/words`)
  await expect(page.locator('.notebook-add-button').first()).toBeVisible()
  await expect(page.getByRole('button', { name: en.account.signOut })).toHaveCount(0)
  const menu = await accountMenu(page)
  await expect(menu).toContainText('@example.com')
  await expect(menu.getByRole('link', { name: en.studio.settings })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await menu.getByRole('button', { name: en.account.signOut }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('the tab names the open page and notebook', async ({ page, nb }) => {
  await page.goto(`${nb.base}/words`)
  await expect(page).toHaveTitle(/^Words · .+ · Vocafolio$/)
  await page.getByRole('link', { name: en.nav.topics, exact: true }).click()
  await expect(page).toHaveTitle(/^Topics · .+ · Vocafolio$/)
  await page.goto('/settings')
  await expect(page).toHaveTitle('Settings · Vocafolio')
})

test('the sign-in page follows the browser language until one is chosen', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'tr-TR' })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Giriş yap' })).toBeVisible()
  await expect(page).toHaveTitle('Giriş yap · Vocafolio')
  await page.evaluate(() => localStorage.setItem('vocafolio.uiLang', 'de'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible()
  await context.close()
})

test('a short page keeps its footer at the bottom of the screen', async ({ page, nb }) => {
  for (const [width, height] of [
    [1440, 1000],
    [390, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto(`${nb.base}/labels?scope=word`)
    await expect(page.locator('.message-book [data-art="label"]')).toBeVisible()
    const footer = (await page.locator('.notebook-footer').boundingBox())!
    // On a phone the footer ends where the bottom navigation starts.
    const end = width === 390 ? (await page.locator('.desk-navigation').boundingBox())!.y : height
    expect(Math.abs(footer.y + footer.height - end)).toBeLessThanOrEqual(1)
  }
})

test('an empty book keeps its two pages: the drawing on the left, the words on the right', async ({
  page,
  nb,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const path of ['words', 'topics', 'labels?scope=word', 'study/reading/history']) {
    await page.goto(`${nb.base}/${path}`)
    const book = page.locator('.open-book.is-even')
    // The book that loads gives way to the empty one first.
    await expect(book.locator('.message-copy h2')).toBeVisible()
    await expect(book).toHaveCount(1)
    const fold = (await book.boundingBox())!
    const middle = fold.x + fold.width / 2
    const drawing = (await book
      .locator('.book-side .message-artwork svg, .study-letter-cards')
      .first()
      .boundingBox())!
    const words = (await book.locator('.book-page .message-copy h2').boundingBox())!
    expect(drawing.x + drawing.width).toBeLessThan(middle)
    expect(words.x).toBeGreaterThan(middle)
  }
  // On a phone both stand below each other instead of the words staying hidden.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${nb.base}/words`)
  await expect(page.locator('.library-book .message-copy').getByRole('button')).toBeVisible()
})

test('an empty journal day shows one calm message instead of zeros', async ({ page, nb }) => {
  await page.goto(`${nb.base}/stats`)
  await expect(page.locator('.insights-day .notebook-message')).toContainText(en.insights.restDay)
  await expect(page.locator('.insights-day .journal-count')).toHaveCount(0)
})

test('on a touch screen list and journal controls answer in a finger-sized area', async ({
  page,
  browser,
  nb,
}) => {
  await nb.addWord('reluctant', 'isteksiz')
  const touch = await browser.newContext({
    storageState: await page.context().storageState(),
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    baseURL: 'http://127.0.0.1:5179',
  })
  try {
    const phone = await touch.newPage()
    await withDeviceVoice(phone)
    await phone.goto(`${nb.base}/words`)
    for (const selector of [
      '.entry-speak-icon',
      '.entry-status-control',
      '.notebook-filter-menu > button',
      '.notebook-more > button',
      '.notebook-row-select',
      '.entry-page-bar .page-back',
      '.entry-page-bar .entry-row-tools button',
    ]) {
      // The last ones are above the word, once its line has been tapped.
      if (selector === '.entry-page-bar .page-back')
        await phone.getByRole('button', { name: 'reluctant', exact: true }).tap()
      const control = phone.locator('main').locator(selector).first()
      await expect(control).toBeVisible()
      // The area may be larger than what is drawn: it is measured by what answers 21px above and below the middle.
      expect(
        await control.evaluate((element) => {
          element.scrollIntoView({ block: 'center' })
          const box = element.getBoundingClientRect()
          const x = box.x + box.width / 2,
            y = box.y + box.height / 2
          return [-21, 21].every((distance) =>
            element.contains(document.elementFromPoint(x, y + distance)),
          )
        }),
        selector,
      ).toBe(true)
    }
    await phone.goto(`${nb.base}/stats`)
    expect(
      (await phone.locator('.insights-segments button').first().boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44)
  } finally {
    await touch.close()
  }
})

test('a larger browser text size enlarges the pages without breaking them', async ({
  page,
  nb,
}) => {
  await nb.addWord('reluctant', 'isteksiz')
  const browserSettings = await page.context().newCDPSession(page)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [path, text] of [
      ['/words', '.notebook-entry-card p, .notebook-row-term'],
      ['/stats', '.insights-metrics span'],
      ['/study', '.study-option p'],
    ]) {
      const size = () =>
        page
          .locator(text)
          .first()
          .evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
      await browserSettings.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } })
      await page.goto(nb.base + path)
      const normal = await size()
      await browserSettings.send('Page.setFontSizes', { fontSizes: { standard: 24, fixed: 19 } })
      // Titles step down one size on narrow pages, so not everything grows by the full half.
      await expect.poll(size).toBeGreaterThan(normal * 1.2)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        `${path} at ${width}px`,
      ).toBeLessThanOrEqual(0)
    }
  }
})

test('the password can be shown and a short one is explained', async ({ page }) => {
  await page.context().clearCookies()
  await page.goto('/')
  await page.getByRole('button', { name: en.account.register, exact: true }).click()
  const password = page.locator('input[name="password"]')
  await page.locator('input[name="email"]').fill('someone@example.com')
  await password.fill('abc')
  await expect(password).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: en.account.showPassword, exact: true }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: en.account.hidePassword, exact: true }).click()
  await expect(password).toHaveAttribute('type', 'password')
  await password.press('End')
  await password.pressSequentially('d')
  const submit = page.locator('.account-form .btn-primary')
  const place = await submit.boundingBox()
  await submit.click()
  await expect(page.locator('.field-message')).toHaveText(
    en.fieldMessage.tooShort.replace('{{count}}', '12'),
  )
  // The message lies over the form and moves nothing in it.
  expect(await submit.boundingBox()).toEqual(place)
})

test('the top bar stays in sight and the selected tab joins its sheet', async ({ page, nb }) => {
  await page.setViewportSize({ width: 1366, height: 500 })
  await page.goto(`${nb.base}/study/reading`)
  const fade = () =>
    page
      .locator('.notebook-masthead')
      .evaluate((element) => getComputedStyle(element, '::after').content)
  // At the top of a page nothing is drawn below the bar.
  expect(await fade()).toBe('none')
  const tabs = page.locator('.study-tabs')
  await tabs.getByRole('button', { name: en.studio.input.own, exact: true }).click()
  const place = (selector: string) =>
    tabs.locator(selector).evaluate((element) => {
      const { x, width } = element.getBoundingClientRect()
      return [x, width].map(Math.round)
    })
  await expect
    .poll(() => place('.study-tabs-indicator'))
    .toEqual(await place('button[aria-pressed="true"]'))
  await page.evaluate(() => scrollTo(0, 300))
  await expect
    .poll(async () => (await page.locator('.desk-navigation').boundingBox())!.y)
    .toBeGreaterThanOrEqual(0)
  expect(await fade()).not.toBe('none')
  await expect(page.locator('.notebook-masthead')).toHaveCSS('border-bottom-width', '0px')
})

test('a refused sign-in is explained in the same message and does not block the form', async ({
  page,
}) => {
  await page.context().clearCookies()
  await page.goto('/')
  await page.locator('input[name="email"]').fill('nobody@example.com')
  const password = page.locator('input[name="password"]')
  await password.fill('wrong password here')
  const submit = page.locator('.account-form .btn-primary')
  const place = await submit.boundingBox()
  const message = page.locator('.field-message')
  // The second try shows that the message does not block the form.
  for (let attempt = 0; attempt < 2; attempt++) {
    await submit.click()
    await expect(message).toHaveText(en.account.invalidCredentials)
    await expect(password).toBeFocused()
    expect(await submit.boundingBox()).toEqual(place)
    await password.press('End')
    await password.pressSequentially('x')
    await expect(message).toHaveCount(0)
  }
})

test('the open notebook marks the chosen word and returns to it after editing', async ({
  page,
  nb,
}) => {
  const cat = await nb.addWord('cat', 'kedi', {
    example_sentence: 'The caterpillar saw the Cat.',
  })
  await nb.addWord('dog', 'köpek')
  await nb.startLearning('words', cat.id)
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${nb.base}/words`)
  const book = page.locator('.library-book')
  const chosen = async (name: string) => {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(book.locator('.entry-detail-title')).toHaveText(name)
    await expect(page.locator('.notebook-entry-card.is-selected')).toContainText(name)
  }
  await chosen('dog')
  await expect(book.locator('mark')).toHaveCount(0)
  await chosen('cat')
  // The word itself, not the same letters inside a longer one.
  await expect(book.locator('mark')).toHaveText(['Cat'])

  // The menu of another line edits that word, and the notebook then shows it: no panel in between.
  for (const save of [false, true]) {
    await chosen('cat')
    await page.getByRole('button', { name: `${en.library.actions}: dog`, exact: true }).click()
    await expect(page.locator('.entry-action-popover .menu-option')).toHaveText([
      en.common.edit,
      en.common.delete,
    ])
    await page
      .locator('.entry-action-popover')
      .getByRole('button', { name: en.common.edit, exact: true })
      .click()
    const dialog = page.getByRole('dialog', { name: en.words.editTitle })
    await expect(dialog.locator('form.entry-form')).toBeVisible()
    await dialog
      .getByRole('button', { name: save ? en.common.save : en.common.cancel, exact: true })
      .click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(book.locator('.entry-detail-title')).toHaveText('dog')
  }

  // The text of a switch stays inside it on the smallest screen.
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto(`${nb.base}/study/reading`)
  const switches = page.locator('.segmented:not(.is-boxed)')
  await expect(switches.first()).toBeVisible()
  const overflow = await switches.evaluateAll((all) =>
    all.map((one) => {
      const text = document.createRange()
      text.selectNodeContents(one.querySelector('button:last-of-type')!)
      return text.getBoundingClientRect().right - one.getBoundingClientRect().right
    }),
  )
  expect(Math.max(...overflow)).toBeLessThan(0)
})

test('on a phone a word opens in place of the list and Back returns to its line', async ({
  page,
  nb,
}) => {
  for (let i = 0; i < 9; i++) await nb.addWord(`word ${i}`, `anlam ${i}`)
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto(`${nb.base}/words`)
  const book = page.locator('.library-book')
  const title = book.locator('.entry-detail-title')
  const list = page.locator('.notebook-list')
  const line = page.getByRole('button', { name: 'word 6', exact: true })
  await line.scrollIntoViewIfNeeded()
  await page.evaluate(() => scrollBy(0, 120))
  const place = await page.evaluate(() => scrollY)
  expect(place).toBeGreaterThan(0)
  await line.click()
  await expect(title).toHaveText('word 6')
  await expect(page).toHaveURL(/entry=\d+/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(list).toBeHidden()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)

  // Its neighbours follow the order of the list, and stay one step away from it.
  const bar = page.locator('.entry-page-bar')
  await expect(bar).toContainText('7 / 9')
  await bar.getByRole('button', { name: en.editor.next, exact: true }).click()
  await expect(title).toHaveText('word 7')
  await expect(bar).toContainText('8 / 9')
  await page.goBack()
  await expect(list).toBeVisible()
  await expect(page).not.toHaveURL(/entry=/)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(place, -1)

  // Editing comes back to the word, deleting to the list.
  await line.click()
  const menu = bar.getByRole('button', { name: `${en.library.actions}: word 6`, exact: true })
  await menu.click()
  await bar.getByRole('button', { name: en.common.edit, exact: true }).click()
  const form = page.getByRole('dialog').locator('form.entry-form')
  await form.locator('input').first().fill('word six')
  await form.locator('input').first().press('Enter')
  await expect(form).toHaveCount(0)
  await expect(title).toHaveText('word six')
  await bar.getByRole('button', { name: `${en.library.actions}: word six`, exact: true }).click()
  await bar.getByRole('button', { name: en.common.delete, exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.common.delete, exact: true })
    .click()
  await expect(list.locator('> li')).toHaveCount(8)
  await expect(page).not.toHaveURL(/entry=/)
})

test('on a phone the length of a text is one slider with a stop for each choice', async ({
  page,
  nb,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const area of ['reading', 'listening']) {
    await page.goto(`${nb.base}/study/${area}`)
    const slider = page.getByRole('slider')
    await expect(slider).toHaveAttribute('max', '4')
    const middle = await slider.getAttribute('aria-valuetext')
    await slider.press('End')
    await expect(slider).toHaveValue('4')
    const longest = (await slider.getAttribute('aria-valuetext'))!
    expect(longest).not.toBe(middle)
    await expect(page.locator('.length-slider output')).toHaveText(longest.replace(', ', ' · '))
    // The choice stays when the boxes of a wide screen take over.
    await page.setViewportSize({ width: 1440, height: 844 })
    await expect(page.locator('.reading-lengths [aria-pressed="true"]')).toContainText(
      longest.split(', ')[1],
    )
    await page.setViewportSize({ width: 390, height: 844 })
  }
})

test('an open entry scrolls only up and down, and pointing at a line marks its name', async ({
  page,
  nb,
}) => {
  await withDeviceVoice(page)
  await nb.addWord('first', 'ilk')
  await nb.addWord('second', 'ikinci')
  await page.setViewportSize({ width: 1440, height: 700 })
  await page.goto(`${nb.base}/words`)
  const detail = page.locator('.notebook-detail-panel > .entry-detail')
  await expect(detail.locator('.entry-speak-icon').first()).toBeVisible()
  expect(await detail.evaluate((entry) => entry.scrollWidth - entry.clientWidth)).toBe(0)
  const line = page.locator('.notebook-entry-card:not(.is-selected)')
  const name = line.locator('.notebook-row-term > span')
  await expect(name).toHaveCSS('background-size', '0px 100%, 0px 100%')
  await line.hover()
  await expect(line).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(name).toHaveCSS('transition-duration', '0.25s')
  await expect(name).toHaveCSS('background-size', '0px 100%, 100% 100%')

  // Choosing it draws the darker stroke, and the one of the entry left behind is taken back.
  const others = page.locator('.notebook-row-term > span')
  await others.evaluateAll((names) => {
    const seen = ((window as unknown as { strokes: string[] }).strokes = [] as string[])
    for (const one of names)
      one.addEventListener('transitionend', () => seen.push(one.textContent ?? ''))
  })
  await line.click()
  await expect
    .poll(() =>
      page.evaluate(() => [
        ...new Set((window as unknown as { strokes: string[] }).strokes.toSorted()),
      ]),
    )
    .toEqual(['first', 'second'])
  await expect(page.locator('.is-selected .notebook-row-term > span')).toHaveCSS(
    'background-size',
    '100% 100%, 100% 100%',
  )
})

test('the study pickers mark the name pointed at like the lists do', async ({ page, nb }) => {
  const word = await nb.addWord('above', 'üstünde', { level: 'A2' })
  await nb.startLearning('words', word.id)
  await page.goto(`${nb.base}/study/vocabulary?mode=learn`)
  const row = page.locator('.study-picker-fiche')
  const name = row.locator('.pen-mark')
  await expect(name).toHaveCSS('background-size', '0px 100%, 0px 100%')
  await row.hover()
  await expect(name).toHaveCSS('background-size', '0px 100%, 100% 100%')
  await expect(row).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const marker = (await name.boundingBox())!
  const level = (await row.locator('.lesson-level').boundingBox())!
  expect(level.x - marker.x - marker.width).toBeCloseTo(6, 0)
  // Only the button starts the lesson.
  await name.click()
  await expect(page).toHaveURL(/vocabulary\?mode=learn$/)
})

test('opening a part of an entry grows smoothly and moves nothing sideways', async ({
  page,
  nb,
}) => {
  await withDeviceVoice(page)
  await nb.addWord('humid', 'nemli', {
    pronunciation_note_native: 'Uzun bir not. '.repeat(60),
    synonyms: 'damp',
  })
  await page.setViewportSize({ width: 1440, height: 620 })
  await page.goto(`${nb.base}/words`)
  const entry = page.locator('.notebook-detail-panel > .entry-detail')
  const part = entry.locator('details').first()
  const study = entry.locator('.book-actions > :last-child')
  const right = async () => {
    const [line, button] = [(await part.boundingBox())!, (await study.boundingBox())!]
    return [line.x + line.width, button.x + button.width]
  }
  // The speech button stands close to the word without touching its marker.
  const heading = page.locator('.notebook-row-heading').first()
  const marker = (await heading.locator('.notebook-row-term > span').boundingBox())!
  const speech = (await heading.locator('.speech-control').boundingBox())!
  expect(speech.x - marker.x - marker.width).toBeCloseTo(4, 0)

  const before = await right()
  expect(before[0]).toBeCloseTo(before[1], 0)
  const height = () => part.evaluate((element) => element.getBoundingClientRect().height)
  const closed = await height()
  expect(await entry.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(false)
  // Slowed down, so that a slow machine also paints heights between closed and open.
  await page.addStyleTag({
    content: 'details::details-content { transition-duration: 2s !important }',
  })
  await part.evaluate((element) => {
    const frames = ((window as unknown as { frames: number[] }).frames = [] as number[])
    const record = () => {
      frames.push(element.getBoundingClientRect().height)
      requestAnimationFrame(record)
    }
    record()
  })
  await part.locator('summary').click()
  await expect
    .poll(() => part.evaluate((element) => getComputedStyle(element, '::details-content').opacity))
    .toBe('1')
  expect(await entry.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
  const open = await height()
  expect(open).toBeGreaterThan(closed + 100)
  const frames = await page.evaluate(() => (window as unknown as { frames: number[] }).frames)
  expect(frames.filter((value) => value > closed + 1 && value < open - 1).length).toBeGreaterThan(2)
  expect(await right()).toEqual(before)
  await part.locator('summary').click()
  await expect.poll(height).toBeCloseTo(closed, 0)
})

test('the foot of a list is one line, and the filters choose how many it shows', async ({
  page,
  nb,
}) => {
  for (let i = 1; i <= 7; i++) await nb.addTopic(`Topic ${i}`, 'Text')
  await page.goto(`${nb.base}/topics`)
  const foot = page.locator('.library-pagination')
  await expect(foot).toHaveText('1–7 of 7')
  await page.locator('.notebook-filter-menu > button').click()
  await page
    .getByRole('dialog', { name: en.words.filters })
    .or(page.locator('.menu-filters'))
    .first()
    .getByRole('button', { name: '5', exact: true })
    .click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.notebook-entry-card')).toHaveCount(5)
  await expect(foot.locator('> span')).toHaveText('1–5 of 7')
  for (const width of [1440, 1000, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    const [range, pages] = [
      (await foot.locator('> span').boundingBox())!,
      (await foot.locator('nav').boundingBox())!,
    ]
    expect(range.y + range.height / 2).toBeCloseTo(pages.y + pages.height / 2, 0)
    expect(range.x + range.width).toBeLessThan(pages.x)
    expect(await foot.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(8)
  }
  await foot.getByRole('button', { name: en.words.nextPage }).click()
  await expect(foot.locator('> span')).toHaveText('6–7 of 7')
})

test('two filters chosen in quick succession are both kept', async ({ page, nb }) => {
  await nb.addTopic('Articles', 'Text')
  await page.goto(`${nb.base}/topics`)
  await page.locator('.notebook-filter-menu > button').click()
  const chip = (name: string) =>
    page.locator('.menu-filters').getByRole('button', { name, exact: true })
  const [first, second] = [
    await chip(en.learning.new).elementHandle(),
    await chip(en.learning.learning).elementHandle(),
  ]
  // The second one comes before the page was drawn with the first.
  await page.evaluate(
    async ([one, two]) => {
      ;(one as HTMLElement).click()
      await new Promise((resolve) => setTimeout(resolve))
      ;(two as HTMLElement).click()
    },
    [first, second],
  )
  await expect(page).toHaveURL(/status=new&status=learning/)
})

test('the top bar stays exactly where it is while the page scrolls', async ({ page, nb }) => {
  await page.setViewportSize({ width: 1440, height: 520 })
  await page.goto(`${nb.base}/today`)
  await expect(page.locator('.today-start:not(.is-loading)')).toBeVisible()
  const places = () =>
    page
      .locator(
        '.notebook-brand, .notebook-switcher-trigger, .desk-nav-item, .account-menu > button',
      )
      .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top))
  const before = await places()
  expect(before.length).toBeGreaterThan(6)
  for (const distance of [4, 200]) {
    await page.evaluate((top) => window.scrollTo(0, top), distance)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(distance)
    expect(await places()).toEqual(before)
  }
})

test('lists and tooltips stand above the page: they move nothing and are never cut off', async ({
  page,
  nb,
}) => {
  await withDeviceVoice(page)
  await nb.addWord('humid', 'nemli')
  const visible = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const box = element.getBoundingClientRect()
      const bar = document.querySelector('.notebook-masthead')!.getBoundingClientRect()
      const dialog = document.querySelector('[aria-modal="true"]')
      // elementFromPoint does not see a tooltip, so its layer and place are checked instead.
      return (
        element.matches(':popover-open') &&
        box.top >= (dialog ? 0 : bar.bottom) &&
        box.left >= 0 &&
        box.right <= document.documentElement.clientWidth &&
        box.bottom <= window.innerHeight
      )
    })

  // The languages of a new notebook open over the form instead of pushing it down.
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1280, height: 520 },
    { width: 390, height: 700 },
  ]) {
    await page.setViewportSize(size)
    await page.goto('/languages?create=1')
    const next = page.locator('[data-language-field="native"]')
    await expect(next).toBeVisible()
    // Measured only once the dialog has finished opening.
    await page.evaluate(() => Promise.all(document.getAnimations().map((item) => item.finished)))
    const before = await next.boundingBox()
    await page.locator('.notebook-language-trigger').first().click()
    await expect(page.locator('.notebook-language-options')).toBeVisible()
    expect(await next.boundingBox()).toEqual(before)
    expect(await visible('.notebook-language-options')).toBe(true)
  }

  // A list that opens upwards stops below the top bar.
  await page.setViewportSize({ width: 1200, height: 520 })
  await page.goto(`${nb.base}/study/writing`)
  await expect(page.locator('.reading-setup-footer')).toBeVisible()
  await page.locator('.reading-select-trigger').first().click()
  await expect(page.locator('.field-menu')).toBeVisible()
  expect(await visible('.field-menu')).toBe(true)

  // The speech button at the top of the entry shows its whole name.
  await page.goto(`${nb.base}/words`)
  await page.locator('.entry-detail .speech-control').first().hover()
  await expect(page.locator('.app-tooltip')).toHaveText(en.words.speak)
  expect(await visible('.app-tooltip')).toBe(true)
  await page.mouse.move(2, 300)
  await expect(page.locator('.app-tooltip')).toHaveCount(0)
})
