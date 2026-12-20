import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'correct horse battery'

/** Changes data the way another tab would: same session, outside the page under test. */
async function inOtherTab(page: Page, method: 'GET' | 'PUT' | 'POST', path: string, data?: unknown) {
  const token = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')?.value ?? ''
  const response = await page.request.fetch(path, {method, data, headers: {'X-XSRF-TOKEN': token}})
  expect(response.ok(), await response.text()).toBeTruthy()
  return response.json()
}

async function register(page: Page): Promise<string> {
  const email = `user-${crypto.randomUUID()}@example.com`
  await page.goto('/')
  await expect(page.getByRole('heading', {name: 'Sign in'})).toBeVisible()
  await expect(page.getByText('Your session has ended.', {exact: false})).toHaveCount(0)
  await page.getByRole('button', {name: 'Create account'}).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', {name: 'Create account'}).click()
  await expect(page.getByRole('button', {name: 'Sign out'})).toBeVisible()
  return email
}

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', {name: 'Sign in'}).click()
}

async function createNotebook(page: Page, target: string, native: string): Promise<number> {
  await page.goto('/languages?create=1')
  const dialog = page.getByRole('dialog')
  for (const [field, language] of [['target', target], ['native', native]]) {
    await dialog.locator(`[data-language-field="${field}"] .notebook-language-trigger`).click()
    await dialog.getByRole('option', {name: language}).click()
  }
  await dialog.getByRole('button', {name: 'Create notebook'}).click()
  await expect(page).toHaveURL(/\/languages\/notebook-\d+\/words$/)
  return Number(/notebook-(\d+)/.exec(page.url())![1])
}

async function addWord(page: Page, term: string, meaning: string) {
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[data-quick-add-first]').fill(term)
  await dialog.locator('.entry-form-section input.input').nth(1).fill(meaning)
  await dialog.locator('button[type=submit][value=add]').click()
  await expect(dialog).toBeHidden()
  await expect(row(page, term)).toBeVisible()
}

const row = (page: Page, name: string) => page.locator('.notebook-entry-card').filter({has: page.getByRole('button', {name, exact: true})})

test('accounts: wrong password, sign out, session end and return to the same page', async ({page, browser}) => {
  const email = await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  await addWord(page, 'gatto', 'kedi')

  // Another person does not see this notebook.
  const stranger = await (await browser.newContext()).newPage()
  await register(stranger)
  await stranger.goto(`/languages/notebook-${id}/words`)
  await expect(stranger).toHaveURL(/\/languages$/)
  await expect(stranger.getByText('gatto')).toHaveCount(0)
  await stranger.context().close()

  // The session disappears while the page is open.
  await page.context().clearCookies()
  await page.getByRole('link', {name: 'Topics'}).click()
  await expect(page.getByText('Your session has ended.', {exact: false})).toBeVisible()
  await signIn(page, email)
  await expect(page).toHaveURL(new RegExp(`/languages/notebook-${id}/topics$`))
  await expect(page.locator('.notebook-add-button').first()).toBeVisible()

  await page.getByRole('button', {name: 'Sign out'}).click()
  await expect(page.getByRole('heading', {name: 'Sign in'})).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('not the password')
  await page.getByRole('button', {name: 'Sign in'}).click()
  await expect(page.getByRole('alert')).toHaveText('The email or password is incorrect.')
  await signIn(page, email)
  await expect(page.getByRole('button', {name: 'Sign out'})).toBeVisible()
})

test('only connected areas are offered', async ({page}) => {
  await register(page)
  const id = await createNotebook(page, 'German', 'English')
  await expect(page.locator('.desk-nav-item')).toHaveCount(2)
  await expect(page.getByRole('link', {name: 'Settings'})).toHaveCount(0)
  for (const path of ['', '/today', '/study', '/study/reading', '/stats']) {
    await page.goto(`/languages/notebook-${id}${path}`)
    await expect(page).toHaveURL(new RegExp(`/languages/notebook-${id}/words$`))
  }
  await page.locator('.notebook-add-button').first().click()
  await expect(page.getByRole('dialog').locator('.entry-ai-button')).toHaveCount(0)
})

test('notebooks: order, duplicate, delete and undo', async ({page}) => {
  await register(page)
  await createNotebook(page, 'Italian', 'Turkish')
  await createNotebook(page, 'Spanish', 'Turkish')

  await page.goto('/languages?create=1')
  const dialog = page.getByRole('dialog')
  for (const [field, language] of [['target', 'Italian'], ['native', 'Turkish']]) {
    await dialog.locator(`[data-language-field="${field}"] .notebook-language-trigger`).click()
    await expect(dialog.locator('.notebook-language-add')).toHaveCount(0)
    await dialog.getByRole('option', {name: language}).click()
  }
  await dialog.getByRole('button', {name: 'Create notebook'}).click()
  await expect(dialog.getByRole('alert')).toContainText('already exists')

  await page.goto('/languages')
  const covers = page.locator('.desk-cover h2')
  await expect(covers).toHaveText(['Italian', 'Spanish'])
  await page.getByRole('button', {name: 'Manage notebooks'}).click()
  await page.locator('.notebook-organizer-card').first().getByRole('button', {name: /Move later/}).click()
  await expect(page.getByText('Order saved')).toBeVisible()
  await page.reload()
  await expect(covers).toHaveText(['Spanish', 'Italian'])

  await page.getByRole('button', {name: 'Manage notebooks'}).click()
  await page.locator('.notebook-organizer-card').first().getByRole('button', {name: /^Delete/}).click()
  await page.getByRole('button', {name: 'Yes'}).click()
  await expect(page.locator('.notebook-organizer-card')).toHaveCount(1)
  await page.locator('.notification-action').click()
  await expect(page.locator('.notebook-organizer-card')).toHaveCount(2)
})

test('words: edit, conflict, status, search, undo and CSV', async ({page}) => {
  await register(page)
  const id = await createNotebook(page, 'Italian', 'Turkish')
  const words = `/api/notebooks/${id}/words`
  await addWord(page, 'gatto', 'kedi')
  await addWord(page, 'cane', 'köpek')

  // A status change made here must not look like somebody else's edit.
  await row(page, 'cane').locator('.entry-status-control').click()
  await row(page, 'cane').locator('.entry-action-popover').getByRole('button', {name: 'Learning'}).click()
  await page.getByRole('button', {name: 'Yes'}).click()
  await expect(row(page, 'cane').locator('.entry-status-control')).toHaveAttribute('data-status', 'learning')
  await row(page, 'cane').getByRole('button', {name: /^Edit/}).click()
  const dialog = page.getByRole('dialog')
  const meaning = dialog.locator('.entry-form-section').first().locator('input.input').nth(1)
  await expect(meaning).toHaveValue('köpek')
  await meaning.fill('it')
  await dialog.getByRole('button', {name: 'Save'}).click()
  await expect(dialog.locator('.entry-meaning').first()).toHaveText('it')
  await page.keyboard.press('Escape')

  // The word changes elsewhere while its form is open.
  await row(page, 'gatto').getByRole('button', {name: /^Edit/}).click()
  await expect(meaning).toHaveValue('kedi')
  const listed = (await inOtherTab(page, 'GET', `${words}?search=gatto`)).items[0]
  const current = await inOtherTab(page, 'GET', `${words}/${listed.id}`)
  await inOtherTab(page, 'PUT', `${words}/${listed.id}`, {...current, label_ids: [], meanings: {tr: 'erkek kedi'}})
  await meaning.fill('pisi')
  await dialog.getByRole('button', {name: 'Save'}).click()
  await expect(dialog.getByRole('alert')).toContainText('changed somewhere else')
  await expect(meaning).toHaveValue('pisi')
  await dialog.getByRole('button', {name: 'Load current version'}).click()
  await expect(meaning).toHaveValue('erkek kedi')
  await meaning.fill('pisi')
  await dialog.getByRole('button', {name: 'Save'}).click()
  await expect(dialog.locator('.entry-meaning').first()).toHaveText('pisi')
  await page.keyboard.press('Escape')

  // Search, then export only what is found.
  await page.locator('.notebook-list-toolbar input').fill('gat')
  await expect(page.locator('.notebook-entry-card')).toHaveCount(1)
  await page.locator('.notebook-list-toolbar button[aria-expanded]').click()
  await page.getByRole('button', {name: /^Export/}).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', {name: 'Yes'}).click()
  const csv = await readFile(await (await download).path(), 'utf8')
  expect(csv).toContain('gatto')
  expect(csv).not.toContain('cane')

  // The same file again replaces the word; a new word and an unknown word type are added to it.
  const lines = csv.trimEnd().split(/\r?\n/)
  const changed = [lines[0], lines[1].replace('pisi', 'kedicik'), lines[1].replace('gatto', 'topo').replace('pisi', 'fare'),
    lines[1].replace('gatto', 'ciao').replace(/^("?ciao"?),[^,]*/, '$1,greeting')].join('\r\n')
  await page.locator('.notebook-list-toolbar button[aria-expanded]').click()
  await page.getByRole('button', {name: /^Import/}).click()
  await dialog.locator('input[type=file]').setInputFiles({name: 'animals.csv', mimeType: 'text/csv', buffer: Buffer.from(changed)})
  await dialog.getByRole('button', {name: /Replace/}).first().click()
  await dialog.getByRole('button', {name: /^Import/}).click()
  await expect(dialog.getByText('Unknown word type.')).toBeVisible()
  await dialog.getByRole('button', {name: 'Close'}).last().click()
  const after = await inOtherTab(page, 'GET', `${words}/export`)
  expect(after.map((word: {term: string; meanings: {tr: string}}) => [word.term, word.meanings.tr]).sort())
    .toEqual([['cane', 'it'], ['gatto', 'kedicik'], ['topo', 'fare']])

  // Undo of a new word, then delete.
  await page.goto(`/languages/notebook-${id}/words`)
  await addWord(page, 'uccello', 'kuş')
  await page.locator('.notification-action').click()
  await expect(row(page, 'uccello')).toHaveCount(0)
  await row(page, 'topo').locator('.entry-row-tools button[aria-expanded]').click()
  await row(page, 'topo').getByRole('button', {name: 'Delete'}).click()
  await page.getByRole('button', {name: 'Yes'}).click()
  await expect(row(page, 'topo')).toHaveCount(0)
})

test('topics and labels: add, conflict, status, import and label order', async ({page}) => {
  await register(page)
  const id = await createNotebook(page, 'French', 'English')
  const base = `/api/notebooks/${id}`
  await page.getByRole('link', {name: 'Topics'}).click()
  await page.locator('.notebook-add-button').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[name=title]').fill('Passé composé')
  await dialog.locator('[name=description]').fill('Finished actions')
  await dialog.locator('button[type=submit][value=add]').click()
  await expect(row(page, 'Passé composé')).toBeVisible()

  await row(page, 'Passé composé').locator('.entry-status-control').click()
  await page.locator('.entry-action-popover').getByRole('button', {name: 'Learning'}).click()
  await page.getByRole('button', {name: 'Yes'}).click()
  await expect(row(page, 'Passé composé').locator('.entry-status-control')).toHaveAttribute('data-status', 'learning')

  await row(page, 'Passé composé').getByRole('button', {name: /^Edit/}).click()
  const topic = (await inOtherTab(page, 'GET', `${base}/topics`)).items[0]
  await inOtherTab(page, 'PUT', `${base}/topics/${topic.id}`, {...topic, label_ids: [], description: 'Changed elsewhere'})
  await dialog.locator('[name=description]').fill('My text')
  await dialog.getByRole('button', {name: 'Save'}).click()
  await expect(dialog.getByRole('alert')).toContainText('changed somewhere else')
  await dialog.getByRole('button', {name: 'Load current version'}).click()
  await expect(dialog.locator('[name=description]')).toHaveValue('Changed elsewhere')
  await dialog.locator('[name=description]').fill('My text')
  await dialog.getByRole('button', {name: 'Save'}).click()
  await expect(dialog.locator('.entry-topic-description')).toHaveText('My text')
  await page.keyboard.press('Escape')
  await expect(row(page, 'Passé composé')).toContainText('My text')

  const csv = 'title,description,level,labels\r\nArticles,Le and la,A1,"[""Basics"",""Nouns""]"\r\nPassé composé,Skipped,A1,[]'
  await page.locator('.notebook-list-toolbar button[aria-expanded]').click()
  await page.getByRole('button', {name: /^Import/}).click()
  await dialog.locator('input[type=file]').setInputFiles({name: 'topics.csv', mimeType: 'text/csv', buffer: Buffer.from(csv)})
  await dialog.locator('.btn-primary').click()
  await expect(row(page, 'Articles')).toContainText('Basics')
  await page.keyboard.press('Escape')

  await page.goto(`/languages/notebook-${id}/labels?scope=topic`)
  const labels = page.locator('#main-content li')
  await expect(labels).toHaveCount(2)
  await expect(labels.first()).toContainText('Basics')
  await page.getByRole('button', {name: /Basics/}).focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(300)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await inOtherTab(page, 'GET', `${base}/labels?scope=topic`)).map((label: {name: string}) => label.name))
    .toEqual(['Nouns', 'Basics'])
  await page.getByTitle('Edit').first().click()
  await dialog.locator('input.input').fill('Noun')
  await dialog.getByRole('button', {name: 'Save'}).click()
  await expect(labels.first()).toContainText('Noun')
})
