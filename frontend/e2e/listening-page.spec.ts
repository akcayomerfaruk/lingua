import { changeLanguage } from './helpers'
import type { Page } from '@playwright/test'
import { en, expect, test, chooseSpeed } from './notebook'

// The listening pages. The learner's own texts take 4 seconds to read aloud, generated ones 1 second.

const csrf = async (page: Page) => ({
  'X-XSRF-TOKEN': (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')!
    .value,
})

test('listening history opens from the heading and groups clickable records by date', async ({
  page,
  nb,
}) => {
  const topic = 'Morning conversations around the train station'
  const passage = 'We meet at the station. The train leaves after lunch.'
  const listening = `${nb.api}/listening`
  const { id } = await nb.post(listening, {
    source: 'free',
    level: 'A2',
    listening_title: topic,
    material: passage,
  })
  const other = await nb.post(listening, {
    source: 'free',
    level: 'B1',
    listening_title: 'An evening at the library',
    material: passage,
  })
  for (const session of [id, other.id]) {
    await nb.post(`${listening}/${session}/actions`, { action: 'generate', revision: 0 })
    expect(
      (
        await page.request.post(`${listening}/${session}/audio`, { headers: await csrf(page) })
      ).ok(),
    ).toBeTruthy()
  }
  let { revision } = await nb.get(`${listening}/${other.id}`)
  for (const question of [0, 1, 2, 3]) {
    ;({ revision } = await nb.post(`${listening}/${other.id}/actions`, {
      action: 'listening_answer',
      revision,
      question_index: question,
      option_index: 0,
    }))
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(`${nb.base}/study/listening`)
  await expect(page.locator('.listening-setup .study-tabs').getByRole('button')).toHaveCount(2)
  await page
    .locator('.listening-setup .study-page-heading')
    .getByRole('link', { name: en.listening.history, exact: true })
    .click()
  await expect(page).toHaveURL(/\/listening\/history$/)
  await expect(page.getByRole('heading', { name: en.listening.history, level: 1 })).toBeVisible()
  await page.goto(`${nb.base}/study/listening/history?status=completed&size=25`)
  const history = page.getByRole('region', { name: en.listening.history })
  const search = history.getByRole('searchbox', { name: en.reading.history.search })
  const entry = history.getByRole('button', { name: new RegExp(topic) })
  const facts = (title: string) =>
    history.getByRole('listitem').filter({ hasText: title }).locator('.study-history-meta > *')
  await expect(history.getByRole('heading', { level: 2 })).toHaveCount(1)
  await expect(history.getByRole('listitem')).toHaveCount(2)
  // A large dot and the date begin a day; the next record of that day has a small one.
  const dots = await history
    .getByRole('listitem')
    .evaluateAll((rows) => rows.map((row) => getComputedStyle(row, '::after').width))
  expect(dots).toEqual(['14px', '8px'])
  await expect(history.locator('.timeline time.sr-only')).toHaveCount(1)
  await expect(history.locator('.timeline time').last()).toHaveText(en.desk.today)
  await expect(history.getByRole('combobox')).toHaveCount(1)
  await expect(history.getByRole('listitem').first()).toContainText('An evening at the library')
  await history.getByRole('combobox', { name: new RegExp(en.listening.sort) }).click()
  await history.getByRole('option', { name: en.listening.oldest, exact: true }).click()
  await expect(history.getByRole('listitem').first()).toContainText(topic)
  await expect(facts(topic)).toHaveText(['0:04', 'A2'])
  await expect(facts('An evening at the library')).toHaveText(['0:04', 'B1'])
  // Beside the list stands the chosen record, first of all the first one.
  await expect(entry).toHaveAttribute('aria-pressed', 'true')
  const record = page.locator('.history-record')
  await history.getByRole('button', { name: /An evening at the library/ }).click()
  await expect(record).toContainText('An evening at the library')
  await expect(entry).toHaveAttribute('aria-pressed', 'false')
  await entry.click()
  await expect(record.locator('.study-history-open')).toHaveAttribute(
    'href',
    new RegExp(`/listening/${id}\\?`),
  )
  // It can be heard here; the sound is loaded only then, and choosing another record stops it.
  const player = record.getByRole('group', { name: topic })
  const sound = record.locator('audio')
  await expect(player.locator('.notebook-player-time')).toHaveText('0:000:04')
  expect(await sound.evaluate((audio: HTMLAudioElement) => audio.readyState)).toBe(0)
  await player.getByRole('button', { name: en.audioPlayer.play, exact: true }).click()
  await expect
    .poll(() => sound.evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0)
  await expect(
    player.getByRole('button', { name: en.audioPlayer.pause, exact: true }),
  ).toBeVisible()
  await expect(record).toContainText(en.listening.transcriptLater)
  await expect(record).not.toContainText('We meet at the station')
  await history.getByRole('button', { name: /An evening at the library/ }).click()
  await expect(record.getByRole('button', { name: en.audioPlayer.play, exact: true })).toBeVisible()
  await entry.click()
  await search.focus()
  await expect(search).toHaveCSS('outline-style', 'none')
  await expect(search).toHaveCSS('box-shadow', 'none')

  await search.fill('missing title')
  // The search stays on the left page, the answer stands on the right one.
  await expect(
    page.locator('.book-page').getByRole('heading', { name: en.listening.noMatches }),
  ).toBeVisible()
  await search.fill('train station')
  await expect(entry).toBeVisible()
  await expect(search).toBeFocused()
  await expect(history.getByRole('listitem')).toHaveCount(1)
  await page.setViewportSize({ width: 390, height: 840 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBeTruthy()
  // On a phone the record opens over the list.
  await expect(record).toBeHidden()
  await entry.click()
  const chosen = page.getByRole('dialog', { name: topic })
  await chosen.locator('.study-history-open').click()
  await expect(page).toHaveURL(new RegExp(`/listening/${id}\\?sort=oldest&.*q=train`))
  await expect(page.getByRole('heading', { name: topic, exact: true })).toBeVisible()
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page).toHaveURL(/\/listening\/history\?sort=oldest&.*q=train/)
  await entry.click()
  await chosen
    .getByRole('button', {
      name: en.listening.deleteNamed.replace('{{title}}', topic),
      exact: true,
    })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.common.delete, exact: true })
    .click()
  await expect(entry).toHaveCount(0)
  await page.goto(`${nb.base}/study/listening?view=history`)
  await expect(page).toHaveURL(/\/listening\/history$/)
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page).toHaveURL(/\/listening$/)
})

test('changing interface language preserves the loaded listening audio', async ({ page, nb }) => {
  const session = await nb.post(`${nb.api}/listening`, { source: 'free', level: 'A2' })
  session.has_audio = true
  session.state.material = { title: 'Listening test', passage: 'Test audio.', questions: [] }
  const sessionPath = `${nb.api}/listening/${session.id}`
  const audioPath = `${sessionPath}/audio`
  await page.route(sessionPath, (route) => route.fulfill({ json: session }))
  const wav = Buffer.alloc(32044)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(32036, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(16000, 24)
  wav.writeUInt32LE(32000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(32000, 40)
  await page.route(audioPath, (route) => route.fulfill({ contentType: 'audio/wav', body: wav }))
  let audioRequests = 0
  page.on('request', (req) => {
    if (req.url() === audioPath) audioRequests++
  })
  await page.goto(`${nb.base}/study/listening/${session.id}`)
  const audio = page.locator('audio')
  await expect(audio).toHaveAttribute('src', /^blob:/)
  const source = await audio.getAttribute('src')
  const count = audioRequests
  await changeLanguage(page, 'Türkçe')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  await expect(audio).toHaveAttribute('src', source!)
  expect(audioRequests).toBe(count)
})

test('listening prepares a generated passage and returns to setup without opening the questions', async ({
  page,
  nb,
}) => {
  await page.goto(`${nb.base}/study/listening`)
  await expect(
    page.getByRole('button', { name: en.studio.input.generate, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: en.reading.topicCustom, exact: true }).click()
  const topic = page.getByRole('textbox', { name: en.reading.topic, exact: true })
  await topic.click()
  await expect(topic).toHaveCSS('border-top-color', 'rgb(86, 120, 140)')
  await expect(topic).toHaveCSS('outline-style', 'none')
  await page.getByRole('button', { name: en.reading.topicAutomatic, exact: true }).click()
  const durations = page.getByRole('group', { name: en.listening.duration, exact: true })
  await expect(durations.getByRole('button')).toHaveCount(5)
  await expect(durations.getByRole('button', { name: /2 min/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await durations.getByRole('button', { name: /3 min/ }).click()
  await page.getByRole('combobox', { name: new RegExp('^' + en.reading.theme + ' ') }).click()
  await page.getByRole('option', { name: en.reading.options.science, exact: true }).click()
  await page.getByRole('combobox', { name: new RegExp('^' + en.reading.format + ' ') }).click()
  await page.getByRole('option', { name: en.reading.options.news, exact: true }).click()
  let audioRequests = 0
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/listening\/\d+\/audio$/.test(req.url())) audioRequests++
  })
  await page.route('**/listening/*/actions', async (route) => {
    if (route.request().postDataJSON()?.action === 'listening_questions') {
      await route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
    } else await route.continue()
  })
  await page.getByRole('button', { name: en.listening.start, exact: true }).click()
  const preparation = page.locator('.listening-preparation')
  await page.getByRole('button', { name: en.listening.acceptDuration, exact: true }).click()
  await expect(preparation.getByRole('alert')).toContainText(en.studio.errors.provider_unavailable)
  await page.unroute('**/listening/*/actions')
  await preparation.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /^blob:/)
  expect(audioRequests).toBe(1)
  const id = Number(new URL(page.url()).pathname.split('/').at(-1))
  const url = `${nb.api}/listening/${id}`
  const saved = await nb.get(url)
  expect(saved.has_audio).toBe(true)
  expect(saved.state.listening_options).toEqual({
    duration_seconds: 180,
    theme: 'science',
    format: 'news',
  })
  expect(saved.state.material.questions).toHaveLength(4)
  await expect(page.locator('#listening-questions fieldset')).toHaveCount(4)
  await expect(page.locator('#listening-transcript')).toBeHidden()
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page).toHaveURL(/\/listening$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('listening preserves own text, saves native playback rates and explains chosen answers', async ({
  page,
  nb,
}) => {
  const source =
    'We meet at the station.\n\nAnna brings her notebook. We talk about our plans and then take the train home.'
  const title = 'Our train ride'
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(`${nb.base}/study/listening`)
  await expect(page.locator('.listening-setup .study-tabs')).toBeVisible()
  await page.getByRole('button', { name: en.studio.input.own, exact: true }).click()
  await expect(page.getByRole('group', { name: en.listening.duration, exact: true })).toHaveCount(0)
  await page.getByRole('textbox', { name: en.reading.ownTitleLabel, exact: true }).fill(title)
  await expect(page.getByRole('button', { name: en.listening.start, exact: true })).toBeDisabled()
  await page.locator('.reading-own-text').fill(source)
  let audioGets = 0,
    audioPosts = 0,
    materialRequests = 0
  page.on('request', (req) => {
    if (/\/listening\/\d+\/audio$/.test(req.url())) {
      if (req.method() === 'GET') audioGets++
      if (req.method() === 'POST') audioPosts++
    }
    if (
      req.method() === 'POST' &&
      req.url().endsWith('/actions') &&
      req.postDataJSON()?.action === 'generate'
    )
      materialRequests++
  })
  let releaseAudio!: () => void
  const heldAudio = new Promise<void>((resolve) => {
    releaseAudio = resolve
  })
  await page.route(
    '**/listening/*/audio',
    async (route) => {
      await heldAudio
      await route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
    },
    { times: 1 },
  )
  await page.getByRole('button', { name: en.listening.start, exact: true }).click()
  try {
    await expect(
      page.getByRole('status').filter({ hasText: en.listening.preparing.audio }),
    ).toBeVisible()
    await expect(page.locator('.listening-player')).toHaveCount(0)
    const history = await nb.get(
      `${nb.api}/listening/history-page?search=${encodeURIComponent(title)}`,
    )
    expect(history.items).toEqual([])
  } finally {
    releaseAudio()
  }
  const preparation = page.locator('.listening-preparation')
  await expect(preparation.getByRole('alert')).toContainText(en.studio.errors.provider_unavailable)
  await expect(page).toHaveURL(/\/listening$/)
  await preparation.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /^blob:/)
  expect(audioPosts).toBe(2)
  expect(audioGets).toBe(0)
  expect(materialRequests).toBe(1)
  const sid = Number(new URL(page.url()).pathname.split('/').at(-1))
  const path = `${nb.api}/listening/${sid}`
  const saved = await nb.get(path)
  expect(saved.state.material.passage).toBe(source)
  expect(saved.state.listening_options).toBeUndefined()
  await expect(
    page.locator('.listening-player').getByRole('heading', { name: title, exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: en.studio.finish, exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: en.studio.hint, exact: true })).toHaveCount(0)
  // The questions come first; the text stays out of sight until it is asked for.
  const transcript = page.locator('#listening-transcript')
  const questionTab = page.getByRole('button', { name: en.reading.questions, exact: true })
  const textTab = page.getByRole('button', { name: en.listening.transcript, exact: true })
  const player = page.locator('.listening-player')
  await expect(page.locator('#listening-questions')).toBeVisible()
  await expect(transcript).toBeHidden()
  await textTab.click()
  await expect(page.locator('#listening-questions')).toBeHidden()
  expect(await transcript.textContent()).toBe(source)
  const [side, sheet] = await Promise.all(
    [player, transcript].map((element) => element.boundingBox()),
  )
  expect(side!.x + side!.width).toBeLessThanOrEqual(sheet!.x)
  // The collected entries stand at the end of the tabs' row; on a phone only their icon and number fit.
  const row = page.locator('.book-tabs')
  const collected = row.getByRole('button', { name: `${en.reading.collectedTitle} 0`, exact: true })
  const ends = async () => {
    const [line, button] = [(await row.boundingBox())!, (await collected.boundingBox())!]
    expect(button.x + button.width).toBeCloseTo(line.x + line.width, 0)
    return button.width
  }
  const full = await ends()
  await page.setViewportSize({ width: 360, height: 800 })
  // Only the icon and the number are left.
  expect(await ends()).toBeLessThan(full - 50)
  await page.setViewportSize({ width: 1280, height: 720 })
  const speeds = page.getByRole('group', { name: en.studio.speed, exact: true })
  await expect(page.locator('audio')).toBeHidden()
  await player.locator('.notebook-speed-button').click()
  await expect(speeds.getByRole('button')).toHaveCount(7)
  await page.keyboard.press('Escape')
  for (const rate of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]) {
    await chooseSpeed(player, String(rate))
    await expect(player.locator('.notebook-speed-button')).toHaveText(`${rate}×`)
    expect(await page.locator('audio').evaluate((a: HTMLAudioElement) => a.playbackRate)).toBe(rate)
  }
  await expect.poll(async () => (await nb.get(path)).state.audio_speed).toBe(2)
  await chooseSpeed(player, '1')
  await page.getByRole('button', { name: en.audioPlayer.play, exact: true }).click()
  await expect(page.getByRole('button', { name: en.audioPlayer.pause, exact: true })).toBeVisible()
  await page.getByRole('button', { name: en.audioPlayer.pause, exact: true }).click()
  await page.getByRole('button', { name: en.audioPlayer.mute, exact: true }).click()
  expect(await page.locator('audio').evaluate((a: HTMLAudioElement) => a.muted)).toBeTruthy()
  await page.getByRole('button', { name: en.audioPlayer.unmute, exact: true }).click()
  const seek = page.getByRole('slider', { name: en.audioPlayer.seek, exact: true })
  await seek.focus()
  await seek.press('Home')
  await seek.press('ArrowRight')
  await expect.poll(async () => (await nb.get(path)).state.audio_position).toBeCloseTo(0.1, 2)
  await page.getByRole('button', { name: en.audioPlayer.back, exact: true }).click()
  expect(await page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentTime)).toBe(0)
  await page.getByRole('button', { name: en.audioPlayer.forward, exact: true }).click()
  expect(await page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentTime)).toBe(4)
  await expect(player.getByRole('alert')).toHaveCount(0)
  await questionTab.click()
  const questions = page.locator('#listening-questions fieldset')
  const check = page.getByRole('button', { name: en.reading.checkAnswers, exact: true })
  await expect(check).toBeDisabled()
  await page.route(
    `${path}/actions`,
    (route) => route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } }),
    { times: 1 },
  )
  const first = questions.first()
  await first.getByRole('radio').nth(1).check()
  const unsaved = page.getByRole('alert').filter({ hasText: en.listening.saveError })
  await unsaved.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(unsaved).toHaveCount(0)
  await check.click()
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  await expect(questions.nth(1).getByRole('radio').first()).toBeEnabled()
  await page.locator('audio').evaluate((element) => {
    const audio = element as HTMLAudioElement
    audio.playbackRate = 1.5
    audio.currentTime = 2
    audio.dispatchEvent(new Event('pause'))
  })
  await expect.poll(async () => (await nb.get(path)).state.audio_speed).toBe(1.5)
  await expect.poll(async () => (await nb.get(path)).state.audio_position).toBe(2)
  await page.reload()
  await expect
    .poll(() => page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBe(2)
  expect(await page.locator('audio').evaluate((a: HTMLAudioElement) => a.playbackRate)).toBe(1.5)
  await expect(player.locator('.notebook-speed-button')).toHaveText('1.5×')
  await expect(first.locator('.is-wrong').first()).toContainText(en.reading.yourAnswer)
  await expect(first.locator('.is-correct')).toContainText(en.reading.correctAnswer)
  await expect(first.locator('.reading-question-feedback')).toContainText('Yanlış 1')
  for (let i = 1; i < 4; i++) await questions.nth(i).getByRole('radio').first().check()
  await check.click()
  for (let i = 1; i < 4; i++)
    await expect(questions.nth(i).getByRole('status')).toContainText(en.reading.verdictCorrect)
  await expect(check).toHaveCount(0)
  await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')
  await expect(page.locator('.reading-score li')).toHaveCount(4)
  expect((await nb.get(path)).status).toBe('completed')
  await first.getByRole('button', { name: en.reading.locateEvidence, exact: true }).click()
  await expect(page.locator('.listening-source mark')).toBeFocused()
  await expect(page.locator('.listening-source mark')).toHaveText('We meet at the stati')
  expect(await page.locator('.listening-source').textContent()).toBe(source)
  await page.getByRole('button', { name: en.reading.backToQuestion, exact: true }).click()
  await expect(first.locator('.reading-question-feedback')).toBeFocused()
  const candidate = {
    kind: 'word',
    term: 'notebook',
    meaning: 'Defter',
    explanation: 'Yazı yazmak için kullanılır.',
    reliable: true,
    existing_id: null,
    level: 'A1',
    description: '',
    example: 'Anna brings her notebook.',
    translation: 'Anna defterini getiriyor.',
    token: 'listening-word',
  }
  const lexicon = `${nb.api}/reading`
  await page.route(`${lexicon}/explain`, (route) => {
    const selection = route.request().postDataJSON()
    expect(selection.passage).toBe(source)
    expect(source.slice(selection.start, selection.end)).toBe('notebook')
    return route.fulfill({ json: candidate })
  })
  await page.route(`${lexicon}/prepare`, (route) => route.fulfill({ json: candidate }))
  await page.route(`${lexicon}/save`, (route) => {
    expect(route.request().postDataJSON().tokens).toEqual(['listening-word'])
    return route.fulfill({ json: { added: { words: 1, topics: 0 } } })
  })
  await textTab.click()
  const paragraph = page.locator('.listening-source p').nth(1)
  await paragraph.scrollIntoViewIfNeeded()
  await paragraph.evaluate((node) => {
    const content = node.firstChild!
    const offset = content.textContent!.indexOf('notebook')
    const range = document.createRange()
    range.setStart(content, offset)
    range.setEnd(content, offset + 8)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
  })
  await page.getByRole('button', { name: en.reading.explain, exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.reading.collectForReading, exact: true })
    .click()
  await page.getByRole('button', { name: `${en.reading.collectedTitle} 1`, exact: true }).click()
  await expect(page.getByRole('dialog').getByText('notebook', { exact: true })).toBeVisible()
  await page
    .getByRole('dialog')
    .getByRole('button', {
      name: en.reading.addCollected_one.replace('{{count}}', '1'),
      exact: true,
    })
    .click()
  // The notice of collecting may still be there.
  await expect(
    page
      .locator('.operation-notification-card')
      .filter({ hasText: en.reading.wordsAdded_one.replace('{{count}}', '1') }),
  ).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(transcript).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page).toHaveURL(/\/listening$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
