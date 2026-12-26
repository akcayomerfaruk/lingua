import { accountMenu, changeLanguage } from './helpers'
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

  await page.getByRole('button', { name: en.words.nextPage }).click()
  await expect(page.locator('.notebook-list > li')).toHaveCount(4)
  await expect(page.locator('.notebook-list')).toBeFocused()
  await expect
    .poll(() => page.locator('.notebook-list').evaluate((list) => list.getBoundingClientRect().top))
    .toBeGreaterThanOrEqual(0)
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
  const triggers = page.locator('.entry-row-tools button[aria-expanded], .entry-status-control')
  await expect(triggers).toHaveCount(12)
  for (let i = 0; i < 12; i++) {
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
    await expect(page.locator('.notebook-message')).toBeVisible()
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

test('the interface language stands beside the account menu', async ({ page, nb }) => {
  await page.goto(`${nb.base}/words`)
  const language = page.locator('.ui-language-trigger')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(language).toBeVisible()
    const [left, right] = [
      (await language.boundingBox())!,
      (await page.locator('.account-trigger').boundingBox())!,
    ]
    expect(left.x + left.width).toBeLessThanOrEqual(right.x)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await changeLanguage(page, 'Türkçe')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await changeLanguage(page, 'English')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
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
  await expect(page.locator('.fading-item.is-leaving').first()).toHaveAttribute('inert', '', {
    timeout: 10_000,
  })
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
  await expect(page).toHaveTitle(/^Words · .+ · Lingua$/)
  await page.getByRole('link', { name: en.nav.topics, exact: true }).click()
  await expect(page).toHaveTitle(/^Topics · .+ · Lingua$/)
  await page.goto('/settings')
  await expect(page).toHaveTitle('Settings · Lingua')
})

test('the sign-in page follows the browser language until one is chosen', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'tr-TR' })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Giriş yap' })).toBeVisible()
  await expect(page).toHaveTitle('Giriş yap · Lingua')
  await page.evaluate(() => localStorage.setItem('lingua.uiLang', 'de'))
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
    await expect(page.locator('.notebook-message[data-art="label"]')).toBeVisible()
    const footer = (await page.locator('.notebook-footer').boundingBox())!
    // On a phone the footer ends where the bottom navigation starts.
    const end = width === 390 ? (await page.locator('.desk-navigation').boundingBox())!.y : height
    expect(Math.abs(footer.y + footer.height - end)).toBeLessThanOrEqual(1)
  }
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
    // The speech button only appears when the device has a voice for the language.
    await phone.addInitScript(() => {
      Object.defineProperty(speechSynthesis, 'getVoices', {
        value: () => [{ lang: 'en-US', name: 'Test English', default: true }],
      })
    })
    await phone.goto(`${nb.base}/words`)
    for (const selector of [
      '.entry-row-tools button',
      '.entry-speak-icon',
      '.entry-status-control',
      '.notebook-filter-menu > button',
      '.notebook-more > button',
    ]) {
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
