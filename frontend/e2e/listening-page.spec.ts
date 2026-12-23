import type { Page } from '@playwright/test'
import { en, expect, test } from './notebook'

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
  await expect(page.locator('.listening-setup .study-mode-choice').getByRole('button')).toHaveCount(
    2,
  )
  await page
    .locator('.listening-setup > header')
    .getByRole('link', { name: en.listening.history, exact: true })
    .click()
  await expect(page).toHaveURL(/\/listening\/history$/)
  await expect(page.getByRole('heading', { name: en.listening.history, level: 1 })).toBeVisible()
  await expect(page.locator('.reading-history-header a')).toHaveCount(0)
  await page.goto(`${nb.base}/study/listening/history?status=completed&size=25`)
  const history = page.getByRole('region', { name: en.listening.history })
  const search = history.getByRole('searchbox', { name: en.reading.history.search })
  const open = history.getByRole('link', { name: topic, exact: true })
  const row = history
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: topic, exact: true }) })
  await expect(
    history
      .locator('.study-history-day')
      .filter({ has: page.getByRole('link', { name: topic, exact: true }) })
      .getByRole('heading', { level: 2 }),
  ).toBeVisible()
  await expect(history.getByRole('listitem')).toHaveCount(2)
  await expect(history.getByRole('combobox')).toHaveCount(1)
  await expect(history.getByRole('listitem').first()).toContainText('An evening at the library')
  await history.getByRole('combobox', { name: new RegExp(en.listening.sort) }).click()
  await history.getByRole('option', { name: en.listening.oldest, exact: true }).click()
  await expect(history.getByRole('listitem').first()).toContainText(topic)
  await expect(
    history.locator('.study-history-open, .listening-history-excerpt, .study-history-meta time'),
  ).toHaveCount(0)
  await expect(row.locator('.study-history-meta > *')).toHaveText(['0:04', 'A2'])
  await expect(
    history
      .getByRole('listitem')
      .filter({ hasText: 'An evening at the library' })
      .locator('.study-history-meta > *'),
  ).toHaveText(['0:04', 'B1'])
  await expect(open).toHaveAttribute('href', new RegExp(`/listening/${id}\\?sort=oldest$`))
  await search.hover()
  const background = await row.evaluate((element) => getComputedStyle(element).backgroundColor)
  await open.hover()
  await expect(row).not.toHaveCSS('background-color', background)
  await search.hover()
  await search.focus()
  await page.keyboard.press('Tab')
  await open.focus()
  await expect(open).toBeFocused()
  await expect(row).not.toHaveCSS('background-color', background)
  await search.focus()
  await expect(search).toHaveCSS('outline-style', 'none')
  await expect(search).toHaveCSS('box-shadow', 'none')
  await open.hover()

  await search.fill('missing title')
  await expect(history.getByRole('heading', { name: en.listening.noMatches })).toBeVisible()
  await search.fill('train station')
  await expect(open).toBeVisible()
  await expect(search).toBeFocused()
  await expect(history.getByRole('listitem')).toHaveCount(1)
  await page.setViewportSize({ width: 390, height: 840 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBeTruthy()
  await open.scrollIntoViewIfNeeded()
  await open.click()
  await expect(page).toHaveURL(new RegExp(`/listening/${id}\\?sort=oldest&q=train`))
  await expect(page.getByRole('heading', { name: topic, exact: true })).toBeVisible()
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page).toHaveURL(/\/listening\/history\?sort=oldest&q=train/)
  await history
    .getByRole('button', {
      name: en.listening.deleteNamed.replace('{{title}}', topic),
      exact: true,
    })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.common.delete, exact: true })
    .click()
  await expect(open).toHaveCount(0)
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
  await page.locator('.ui-language-trigger').click()
  await page.getByRole('button', { name: 'Türkçe', exact: true }).click()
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
  await expect(preparation.getByRole('alert')).toHaveText(en.studio.errors.provider_unavailable)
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
  await expect(page.locator('#listening-questions')).toBeHidden()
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
  await expect(page.locator('.listening-setup .study-mode-choice')).toBeVisible()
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
  await expect(preparation.getByRole('alert')).toHaveText(en.studio.errors.provider_unavailable)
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
  await expect(page.locator('#listening-transcript')).toHaveAttribute('inert', '')
  await expect(page.locator('#listening-questions')).toBeHidden()
  const transcriptButton = page.getByRole('button', { name: en.studio.transcript, exact: true })
  const questionButton = page.getByRole('button', { name: en.reading.showQuestions, exact: true })
  const transcriptCard = page
    .locator('.study-disclosure')
    .filter({ has: page.locator('#listening-transcript') })
  const questionCard = page.locator('.study-disclosure').filter({ has: questionButton })
  const transcriptBox = (await transcriptCard.boundingBox())!
  const questionBox = (await questionCard.boundingBox())!
  expect(questionBox.y).toBeGreaterThan(transcriptBox.y + transcriptBox.height)
  const questionPanel = page.locator('#listening-question-panel')
  await expect(questionPanel).toHaveCSS('transition-duration', '0.24s, 0.2s, 0s')
  await expect(page.locator('#listening-transcript')).toHaveCSS(
    'transition-duration',
    '0.24s, 0.2s, 0s',
  )
  await transcriptButton.click()
  const transcript = page.locator('#listening-transcript')
  const transcriptTitle = transcript.getByRole('heading', { name: title, level: 2, exact: true })
  await expect(transcriptTitle).toBeVisible()
  const transcriptText = transcript.locator('.listening-transcript-title + .listening-source')
  await expect(transcriptText).toHaveCSS('border-top-width', '0px')
  expect(await transcriptText.textContent()).toBe(source)
  await expect(questionPanel).toHaveAttribute('inert', '')
  await questionButton.scrollIntoViewIfNeeded()
  const beforeQuestions = await page.evaluate(() => window.scrollY)
  await questionButton.click()
  await expect(page.getByRole('heading', { name: en.reading.questions, exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(beforeQuestions)
  await expect(
    page.getByRole('button', { name: en.listening.hideTranscript, exact: true }),
  ).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: en.reading.hideQuestions, exact: true }).click()
  await expect(page.locator('#listening-questions')).toBeHidden()
  await page.getByRole('button', { name: en.listening.hideTranscript, exact: true }).click()
  const speeds = page.getByRole('group', { name: en.studio.speed, exact: true })
  await expect(page.locator('audio')).toBeHidden()
  const playerBox = (await page.locator('.listening-player').boundingBox())!
  const controlBox = (await page.locator('.notebook-player-controls').boundingBox())!
  expect(controlBox.width).toBeGreaterThan(playerBox.width * 0.85)
  await expect(speeds.getByRole('button')).toHaveCount(7)
  await expect(page.locator('.listening-player .reading-select')).toHaveCount(0)
  for (const rate of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]) {
    const button = speeds.getByRole('button', { name: `${rate}×`, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(await page.locator('audio').evaluate((a: HTMLAudioElement) => a.playbackRate)).toBe(rate)
  }
  await expect.poll(async () => (await nb.get(path)).state.audio_speed).toBe(2)
  await speeds.getByRole('button', { name: '1×', exact: true }).click()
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
  await expect(page.locator('.listening-save-state')).toHaveCount(0)
  await page.getByRole('button', { name: en.reading.showQuestions, exact: true }).click()
  const questions = page.locator('#listening-questions fieldset')
  await page.route(
    `${path}/actions`,
    (route) => route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } }),
    { times: 1 },
  )
  const first = questions.first()
  await first.getByRole('radio').nth(1).check()
  await expect(page.locator('.listening-save-state')).toContainText(en.listening.saveError)
  await page
    .locator('.listening-save-state')
    .getByRole('button', { name: en.insights.retry, exact: true })
    .click()
  await expect(page.locator('.listening-save-state')).toHaveCount(0)
  await first.getByRole('button', { name: en.reading.checkQuestion, exact: true }).click()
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
  await expect(
    page
      .getByRole('group', { name: en.studio.speed, exact: true })
      .getByRole('button', { name: '1.5×', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: en.reading.showQuestions, exact: true }).click()
  await expect(first.locator('.is-wrong').first()).toContainText(en.reading.yourAnswer)
  await expect(first.locator('.is-correct')).toContainText(en.reading.correctAnswer)
  await expect(first.locator('.reading-question-feedback')).toContainText('Yanlış 1')
  for (let i = 1; i < 4; i++) {
    await questions.nth(i).getByRole('radio').first().check()
    await questions
      .nth(i)
      .getByRole('button', { name: en.reading.checkQuestion, exact: true })
      .click()
    await expect(questions.nth(i).getByRole('status')).toContainText(en.reading.verdictCorrect)
  }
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
  await page.getByRole('button', { name: `${en.reading.reviewRecords} 1`, exact: true }).click()
  await expect(page.getByRole('dialog').getByText('notebook', { exact: true })).toBeVisible()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.reading.saveNotebook, exact: true })
    .click()
  await expect(page.locator('.operation-notification-card')).toBeVisible()
  await page.getByRole('button', { name: en.listening.hideTranscript, exact: true }).click()
  await expect(page.locator('#listening-transcript')).toHaveAttribute('inert', '')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.setViewportSize({ width: 390, height: 844 })
  await transcriptButton.click()
  await expect(transcriptTitle).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(questionPanel).toHaveCSS('transition-property', 'none')
  await page.getByRole('link', { name: en.common.back, exact: true }).click()
  await expect(page).toHaveURL(/\/listening$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
