import { expect, type Locator, type Page } from '@playwright/test'

const PASSWORD = 'correct horse battery'

/** Changes data the way another tab would: same session, outside the page under test. */
export async function inOtherTab(
  page: Page,
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  path: string,
  data?: unknown,
) {
  const token =
    (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ?? ''
  const response = await page.request.fetch(path, {
    method,
    data,
    headers: { 'X-XSRF-TOKEN': token },
  })
  expect(response.ok(), await response.text()).toBeTruthy()
  const body = await response.text()
  return body && JSON.parse(body)
}

export async function register(page: Page): Promise<string> {
  const email = `user-${crypto.randomUUID()}@example.com`
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByText('Your session has ended.', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('.account-trigger')).toBeVisible()
  return email
}

/**
 * Gives the page a device voice for English. The speech buttons are drawn only when there is one:
 * a Windows computer has it, the machine that runs the tests on GitHub does not.
 */
export async function withDeviceVoice(page: Page) {
  await page.addInitScript(() =>
    Object.defineProperty(speechSynthesis, 'getVoices', {
      value: () => [{ lang: 'en-US', name: 'Test English', default: true }],
    }),
  )
}

/** Opens the menu with the settings and signing out. */
export async function accountMenu(page: Page) {
  await page.locator('.account-trigger').click()
  return page.locator('.account-menu .menu-panel')
}

/** Beside the account menu on a computer, inside it on a phone. */
export async function changeLanguage(page: Page, name: string) {
  let menu = page.locator('.ui-language .menu-panel')
  if (page.viewportSize()!.width <= 760) {
    menu = await accountMenu(page)
    await menu.locator('button[aria-expanded]').click()
  } else await page.locator('.ui-language-trigger').click()
  await menu.getByRole('button', { name, exact: true }).click()
}

export async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

export async function createNotebook(page: Page, target: string, native: string): Promise<number> {
  await page.goto('/languages?create=1')
  const dialog = page.getByRole('dialog')
  for (const [field, language] of [
    ['target', target],
    ['native', native],
  ]) {
    await dialog.locator(`[data-language-field="${field}"] .notebook-language-trigger`).click()
    await dialog.getByRole('option', { name: language }).click()
  }
  await dialog.getByRole('button', { name: 'Create notebook' }).click()
  await expect(page).toHaveURL(/\/languages\/notebook-\d+\/today$/)
  const id = Number(/notebook-(\d+)/.exec(page.url())![1])
  await page.locator('.desk-nav-item[href$="/words"]').click()
  await expect(page).toHaveURL(new RegExp(`/languages/notebook-${id}/words$`))
  return id
}

export async function addWord(page: Page, term: string, meaning: string) {
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[data-quick-add-first]').fill(term)
  await dialog.locator('.entry-form-section input.input').nth(1).fill(meaning)
  await dialog.locator('button[type=submit]').click()
  await expect(dialog).toBeHidden()
  await expect(row(page, term)).toBeVisible()
}

export const row = (page: Page, name: string) =>
  page
    .locator('.notebook-entry-card')
    .filter({ has: page.getByRole('button', { name, exact: true }) })

export async function editRow(page: Page, name: string) {
  await row(page, name).locator('.entry-row-tools button').first().click()
  await row(page, name).getByRole('button', { name: 'Edit', exact: true }).click()
}

/** Selects the first occurrence of the text inside the element, the way a mouse would. */
export async function select(container: Locator, text: string) {
  await container.evaluate((element, wanted) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(wanted)
      if (at < 0) continue
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + wanted.length)
      window.getSelection()!.removeAllRanges()
      window.getSelection()!.addRange(range)
      return
    }
    throw new Error(`"${wanted}" is not on the page`)
  }, text)
}

/** Opens the record chosen in a history. On a phone it is chosen first and stands in a dialog. */
export async function openRecord(page: Page) {
  const entry = page.locator('.study-history-entry').first()
  await expect(entry).toBeVisible()
  if (await page.locator('.history-record').isHidden()) await entry.click()
  await page.locator('.study-history-open').filter({ visible: true }).click()
}

/** Takes the text of a practice to another one. */
export async function carryTo(page: Page, mode: string) {
  await page.locator('.practice-carry').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: mode, exact: true }).check()
  await dialog.locator('.modal-footer .btn-primary').click()
}
