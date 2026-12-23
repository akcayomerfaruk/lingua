import type { Page } from '@playwright/test'
import { en, expect, locale, test, type Notebook } from './notebook'
import { installSoundHarness } from './soundHarness'

// Recording and playing, one sentence at a time. The microphone is played by the harness.

test.beforeEach(({ page }) => installSoundHarness(page))

async function openOwn(
  page: Page,
  nb: Notebook,
  mode: 'pronunciation' | 'shadowing' = 'pronunciation',
) {
  await page.goto(`${nb.base}/study/${mode}`)
  await page.getByRole('button', { name: en.studio.input.own, exact: false }).click()
  await page.locator('textarea').fill('I enjoy walking in the park. We meet near the river.')
  await page.getByRole('button', { name: en.studio.start[mode], exact: true }).click()
  await expect(page.locator('.sound-workspace')).toBeVisible()
}
async function prepare(page: Page) {
  await page.getByRole('button', { name: en.studio.prepareAudio, exact: true }).click()
  await expect(page.locator('.sound-reference audio')).toHaveAttribute('src', /^blob:/)
  await expect(page.locator('.sound-reference .notebook-speed-buttons button')).toHaveCount(7)
  await page.locator('.sound-reference').getByRole('button', { name: '0.75×', exact: true }).click()
  await expect
    .poll(() =>
      page.locator('.sound-reference audio').evaluate((a: HTMLAudioElement) => a.playbackRate),
    )
    .toBe(0.75)
}
async function capture(page: Page) {
  await page.getByRole('button', { name: en.path.record, exact: true }).click()
  await page.getByRole('button', { name: en.path.stop, exact: true }).click()
  await expect(page.locator('.sound-pending')).toBeVisible()
  await expect(page.locator('.sound-pending .notebook-speed-buttons button')).toHaveCount(7)
  await page.locator('.sound-pending').getByRole('button', { name: '1.25×', exact: true }).click()
  await expect
    .poll(() =>
      page.locator('.sound-pending audio').evaluate((a: HTMLAudioElement) => a.playbackRate),
    )
    .toBe(1.25)
}

test('sentence practice keeps one reference, saves an idempotent take and archives its audio review', async ({
  page,
  nb,
}) => {
  await openOwn(page, nb, 'shadowing')
  expect(
    await page.evaluate(() => (window as unknown as { soundTracks: unknown[] }).soundTracks.length),
  ).toBe(0)
  await page
    .getByRole('button', { name: en.sound.sentence.replace('{{n}}', '1'), exact: true })
    .click()
  await prepare(page)
  const source = page.url().split('/').at(-1)!
  const original = await nb.get(`${nb.api}/practice/${source}`)
  const segment = original.state.sound.segments[0].id
  const bytes = await (
    await page.request.get(`${nb.api}/practice/${source}/audio?segment=${segment}`)
  ).body()
  let tts = 0
  await page.route('**/audio?*', async (route) => {
    if (route.request().method() === 'POST') tts++
    await route.continue()
  })
  await page.getByRole('button', { name: en.sound.toPronunciation, exact: true }).click()
  await expect(page).toHaveURL(/\/pronunciation\/-\d+$/)
  await page
    .getByRole('button', { name: en.sound.sentence.replace('{{n}}', '1'), exact: true })
    .click()
  await page.getByRole('button', { name: en.studio.reloadAudio, exact: true }).click()
  await expect(page.locator('.sound-reference .notebook-player')).toBeVisible()
  expect(tts).toBe(0) // Saved reference loads use GET, without requesting synthesis.
  const sid = page.url().split('/').at(-1)!
  expect(
    await (await page.request.get(`${nb.api}/practice/${sid}/audio?segment=${segment}`)).body(),
  ).toEqual(bytes)
  await capture(page)
  let uploads = 0
  await page.route('**/recordings?*', async (route) => {
    if (route.request().method() === 'POST' && uploads++ === 0) {
      await route.fetch()
      await route.abort('failed')
      return
    }
    await route.continue()
  })
  await page.getByRole('button', { name: en.sound.useTake, exact: true }).click()
  await expect(page.locator('.studio-error').first()).toBeVisible()
  await page.getByRole('button', { name: en.sound.useTake, exact: true }).click()
  await expect(page.locator('.sound-take-card')).toHaveCount(1)
  await expect(page.locator('.sound-take-card .notebook-speed-buttons button')).toHaveCount(7)
  await expect(page.locator('.sound-pending')).toHaveCount(0)
  await page.getByRole('button', { name: en.sound.reviewTake, exact: true }).click()
  await expect(page.locator('.sound-feedback')).toBeVisible()
  const takes = await nb.get(`${nb.api}/practice/${sid}/recordings`)
  expect(takes).toHaveLength(1)
  expect(takes[0].segment).toBe(segment)
  expect(takes[0].analysis.status).toBe('reviewed')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  const referencePlayer = (await page.locator('.sound-reference .notebook-player').boundingBox())!
  const referenceText = (await page.locator('.sound-passage').boundingBox())!
  expect(referencePlayer.y + referencePlayer.height).toBeLessThanOrEqual(referenceText.y)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('button', { name: en.studio.finish, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: en.reading.history.finishAction, exact: true }).click()
  await expect(page).toHaveURL(/\/pronunciation\/history$/)
  await page
    .getByRole('link', {
      name: 'I enjoy walking in the park. We meet near the river.',
      exact: true,
    })
    .first()
    .click()
  await expect(page.getByText(en.sound.archived, { exact: true })).toBeVisible()
  await page
    .getByRole('button', { name: en.sound.sentence.replace('{{n}}', '1'), exact: true })
    .click()
  await expect(page.locator('.sound-take-card')).toHaveCount(1)
  await expect(page.locator('.sound-take-card .notebook-speed-buttons button')).toHaveCount(7)
  await expect(page.locator('.sound-feedback')).toBeVisible()
  await expect(page.getByRole('button', { name: en.path.record, exact: true })).toHaveCount(0)
})

test('partial preparation recovers after audio failure and lexical selection uses the reference', async ({
  page,
  nb,
}) => {
  await page.goto(`${nb.base}/study/shadowing`)
  await page.getByRole('button', { name: en.studio.start.shadowing, exact: true }).click()
  let failed = false
  await page.route('**/audio?*', async (route) => {
    if (!failed && route.request().method() === 'POST') {
      failed = true
      await route.fulfill({ status: 503, json: { detail: { code: 'quota_exceeded' } } })
      return
    }
    await route.continue()
  })
  await page.getByRole('button', { name: en.studio.prepareAudio, exact: true }).click()
  await expect(page.locator('.sound-passage')).toContainText('Il gatto dorme')
  await expect(page.locator('.studio-error')).toBeVisible()
  await prepare(page)
  await page.evaluate(() => {
    const el = document.querySelector('[data-message-id]')!,
      node = el.firstChild!
    const range = document.createRange()
    range.setStart(node, 3)
    range.setEnd(node, 8)
    const selection = getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
  })
  let selected = false
  await page.route('**/explain', async (route) => {
    const body = route.request().postDataJSON()
    expect(body.selection).toBe('gatto')
    expect(body.start).toBe(3)
    selected = true
    await route.fulfill({
      status: 200,
      json: {
        reliable: false,
        term: 'gatto',
        explanation: 'A word in the reference.',
        meaning: 'kedi',
      },
    })
  })
  await page.getByRole('button', { name: en.reading.explain, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('A word in the reference.')
  expect(selected).toBeTruthy()
})

test('permission denial, cancelled late permission and expiry release all microphone tracks', async ({
  page,
  nb,
}) => {
  await openOwn(page, nb)
  await prepare(page)
  await page.evaluate(() => {
    ;(window as unknown as { soundPermission: string }).soundPermission = 'deny'
  })
  await page.getByRole('button', { name: en.path.record, exact: true }).click()
  await expect(page.getByText(en.sound.errors.microphone_denied, { exact: true })).toBeVisible()
  await page.evaluate(() => {
    ;(window as unknown as { soundPermission: string }).soundPermission = 'wait'
  })
  await page.getByRole('button', { name: en.path.record, exact: true }).click()
  await page.getByRole('button', { name: en.sound.cancelPermission, exact: true }).click()
  await page.evaluate(() => {
    ;(window as unknown as { soundResolve: () => void }).soundResolve()
  })
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { soundTracks: { stopped: boolean }[] }).soundTracks.every(
          (t) => t.stopped,
        ),
      ),
    )
    .toBeTruthy()
  await page.evaluate(() => {
    ;(window as unknown as { soundPermission: string }).soundPermission = 'allow'
  })
  await page.getByRole('button', { name: en.path.record, exact: true }).click()
  await expect(page.getByRole('button', { name: en.path.stop, exact: true })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('lingua:practice-expired')))
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { soundTracks: { stopped: boolean }[] }).soundTracks.every(
          (t) => t.stopped,
        ),
      ),
    )
    .toBeTruthy()
  await expect(page.getByRole('button', { name: en.path.record, exact: true })).toBeDisabled()
})

test('only one audio plays and recording pauses every player; finish retries keep the original archive choice', async ({
  page,
  nb,
}) => {
  await openOwn(page, nb)
  await prepare(page)
  await capture(page)
  await page.getByRole('button', { name: en.sound.useTake, exact: true }).click()
  await expect(page.locator('.sound-take-card')).toHaveCount(1)
  await expect(page.locator('.sound-take-card .notebook-speed-buttons button')).toHaveCount(7)
  await page.locator('.sound-reference audio').evaluate((a: HTMLAudioElement) => a.play())
  await page.locator('.sound-take-card audio').evaluate((a: HTMLAudioElement) => a.play())
  expect(
    await page.locator('.sound-reference audio').evaluate((a: HTMLAudioElement) => a.paused),
  ).toBeTruthy()
  await page.getByRole('button', { name: en.path.record, exact: true }).click()
  expect(
    await page.locator('.sound-take-card audio').evaluate((a: HTMLAudioElement) => a.paused),
  ).toBeTruthy()
  await page.getByRole('button', { name: en.path.stop, exact: true }).click()
  await page.getByRole('button', { name: en.sound.recordAgain, exact: true }).click()
  let first = true
  await page.route('**/actions', async (route) => {
    if (first && route.request().postDataJSON().action === 'archive_finish') {
      first = false
      await route.fetch()
      await route.abort('failed')
      return
    }
    await route.continue()
  })
  await page.getByRole('button', { name: en.studio.finish, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: en.reading.history.finishAction, exact: true }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.getByRole('checkbox')).toBeDisabled()
  await dialog.getByRole('button', { name: en.reading.history.finishAction, exact: true }).click()
  await expect(page).toHaveURL(/\/pronunciation\/history$/)
})

test('all six interface languages preserve prepared audio and fit a narrow screen', async ({
  page,
  nb,
}) => {
  await openOwn(page, nb, 'shadowing')
  await prepare(page)
  const audio = page.locator('.sound-reference audio'),
    source = await audio.getAttribute('src')
  for (const [code, name] of [
    ['tr', 'Türkçe'],
    ['it', 'Italiano'],
    ['es', 'Español'],
    ['de', 'Deutsch'],
    ['fr', 'Français'],
    ['en', 'English'],
  ]) {
    const texts = locale(code)
    await page.setViewportSize({ width: 1280, height: 780 })
    await page.locator('.ui-language-trigger').click()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await page.setViewportSize({ width: 320, height: 780 })
    await expect(
      page.getByRole('heading', { name: texts.sound.reference, exact: true }),
    ).toBeVisible()
    await expect(audio).toHaveAttribute('src', source!)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy()
  }
})
