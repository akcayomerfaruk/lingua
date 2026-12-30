import { changeLanguage } from './helpers'
import type { Page } from '@playwright/test'
import { en, expect, test } from './notebook'

// The lesson page beyond its rules, which study.spec.ts covers.
// The test server writes its own lessons: "Kedi 7" is the translation of "Arrange gatto 7." or "Write gatto 7.".

async function shown(page: Page, kind: 'Arrange' | 'Write') {
  // The answered question stays on the screen until the next one arrives.
  await expect(page.locator('.study-continue')).toHaveCount(0)
  await expect(page.locator('.lesson-footer .lesson-strip')).toHaveCount(0)
  return `${kind} gatto ${/\d+/.exec(await page.locator('[data-study-source]').innerText())![0]}.`
}

async function choose(page: Page, words: string[]) {
  for (const word of words)
    await page.locator('.study-word-bank button').getByText(word, { exact: true }).click()
}

test('word practice starts fresh, restarts, completes, and updates statistics', async ({
  page,
  nb,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    w.lessonSpeech = []
    w.SpeechSynthesisUtterance = class {
      text: string
      rate = 1
      constructor(text: string) {
        this.text = text
      }
    }
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ lang: 'en-US', name: 'Test Natural', default: true }],
        addEventListener() {},
        removeEventListener() {},
        speak(utterance: unknown) {
          ;(w.lessonSpeech as unknown[]).push(utterance)
        },
        cancel() {},
        pause() {},
        resume() {},
      },
    })
  })
  const openingRequests: string[] = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith('/lessons')) openingRequests.push(req.url())
  })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const nativeDialogs: string[] = []
  page.on('dialog', (dialog) => {
    nativeDialogs.push(dialog.type())
    void dialog.dismiss()
  })
  const word = await nb.addWord('gatto', 'kedi', { part_of_speech: 'noun', level: 'A1' })
  await nb.startLearning('words', word.id)
  await page.setViewportSize({ width: 1440, height: 700 })
  await page.goto(`${nb.base}/study/vocabulary?mode=learn&q=gatto`)
  await page
    .locator('.study-picker-fiche')
    .filter({ has: page.getByText('gatto', { exact: true }) })
    .last()
    .getByRole('button')
    .click()
  await expect(page.getByRole('button', { name: en.studyFlow.begin, exact: true })).toBeVisible()
  expect(openingRequests).toHaveLength(1)
  const examples = page.locator('.lesson-example-grid .context-example')
  await expect(examples).toHaveCount(6)
  await expect(examples.first().locator('blockquote')).toHaveText(/^Example gatto \d+\.$/)
  await expect(examples.first().locator('mark')).toHaveText('gatto')
  await expect(examples.first().locator('.lesson-audio button')).toHaveCount(2)
  const rings = page.locator('.lesson-step-fill')
  await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset', '100')
  await expect(page.locator('.lesson-step-marker').first()).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  )
  await page.evaluate(() => {
    const bottom =
      document.querySelector('.lesson-introduction')!.getBoundingClientRect().bottom + scrollY
    window.scrollTo(0, scrollY + (bottom - innerHeight - scrollY) / 2)
  })
  await expect
    .poll(async () => Number(await rings.nth(0).getAttribute('stroke-dashoffset')))
    .toBeGreaterThan(35)
  await expect
    .poll(async () => Number(await rings.nth(0).getAttribute('stroke-dashoffset')))
    .toBeLessThan(65)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset', '0')
  await expect(page.locator('.lesson-step-check').first()).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset', '0')
  const pronunciation = page.locator('.lesson-pronunciation')
  await pronunciation.getByRole('button', { name: `${en.words.speak}: gatto`, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(
    await page.evaluate(
      () => (window as unknown as { lessonSpeech: { rate: number }[] }).lessonSpeech.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55)
  await pronunciation
    .getByRole('button', { name: `${en.words.speakSlow}: gatto`, exact: true })
    .click()
  expect(
    await page.evaluate(
      () => (window as unknown as { lessonSpeech: { rate: number }[] }).lessonSpeech.at(-1)!.rate,
    ),
  ).toBeCloseTo(0.55 * 0.5)
  await expect(pronunciation.locator('[aria-pressed=true]')).toHaveCount(1)
  await pronunciation
    .getByRole('button', { name: `${en.words.speakSlow}: gatto`, exact: true })
    .click()
  await expect(pronunciation.locator('[aria-pressed=true]')).toHaveCount(0)
  await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
  await expect(page.locator('.lesson-step').nth(0).locator('.lesson-step-check')).toHaveCount(1)
  for (let i = 0; i < 5; i++) {
    const sentence = await shown(page, 'Arrange')
    await choose(page, sentence.split(' '))
    await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
    await expect(page.locator('.study-progress')).toContainText(`${i + 1}/5`)
    await expect(rings.nth(1)).toHaveAttribute('stroke-dashoffset', String(100 - (i + 1) * 20))
    await expect(page.locator('.study-result-words')).toHaveAttribute('aria-label', sentence)
    await expect(page.locator('.study-word-bank')).toHaveCount(0)
    if (i === 0) {
      await page.reload()
      await expect(
        page.getByRole('button', { name: en.studyFlow.begin, exact: true }),
      ).toBeVisible()
      await expect(page.locator('.study-progress .lesson-step')).toHaveCount(4)
      await expect(page.locator('.study-result-words')).toHaveCount(0)
      await expect(page.locator('.study-progress')).toContainText('0/5')
      await page.locator('.lesson-header h1').click()
      await page.setViewportSize({ width: 320, height: 780 })
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBeTruthy()
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.setViewportSize({ width: 1440, height: 700 })
      await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
      await choose(page, (await shown(page, 'Arrange')).split(' '))
      await expect(page.locator('.lesson-draft-note')).toHaveCount(0)
      await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
      await expect(page.locator('.study-progress')).toContainText('1/5')
      const restart = page.getByRole('button', { name: en.reliability.restart, exact: true })
      await restart.click()
      const dialog = page.getByRole('dialog', { name: en.reliability.restart, exact: true })
      await expect(dialog).toBeVisible()
      await expect(dialog).toContainText(en.reliability.restartConfirm)
      await dialog.getByRole('button', { name: en.common.no, exact: true }).click()
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('.study-progress')).toContainText('1/5')
      await restart.click()
      await expect(dialog).toBeVisible()
      await dialog.getByRole('button', { name: en.common.yes, exact: true }).click()
      await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset', '100')
      await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
      await expect(page.locator('.study-progress')).toContainText('0/5')
      await choose(page, (await shown(page, 'Arrange')).split(' '))
      await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
      await expect(page.locator('.study-progress')).toContainText('1/5')
    }
    await page
      .getByRole('button', {
        name: i === 4 ? en.studyFlow.nextStage : en.studyFlow.continue,
        exact: true,
      })
      .click()
  }
  let last = ''
  const lastAnswerIds: string[] = []
  await page.route('**/lessons/*/actions', async (route) => {
    const body = route.request().postDataJSON()
    if (body.action !== 'answer' || body.answer !== last) return route.continue()
    lastAnswerIds.push(body.request_id)
    if (lastAnswerIds.length > 1) return route.continue()
    const saved = await route.fetch()
    expect(saved.ok()).toBeTruthy()
    return route.abort('connectionreset')
  })
  for (let i = 1; i <= 5; i++) {
    const sentence = await shown(page, 'Write')
    if (i === 5) last = sentence
    await page.locator('textarea.study-writing-input').fill(sentence)
    const check = page.getByRole('button', { name: en.lessonNotebook.check, exact: true })
    if (i === 5) {
      await check.click()
      await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
      expect(lastAnswerIds).toHaveLength(2)
      expect(lastAnswerIds[0]).toBe(lastAnswerIds[1])
    } else {
      const response = page.waitForResponse(
        (r) => r.url().endsWith('/actions') && r.request().method() === 'POST',
      )
      await check.click()
      expect((await response).ok()).toBeTruthy()
    }
    await expect(page.locator('.study-result-sentence')).toHaveText(sentence)
    await expect(rings.nth(2)).toHaveAttribute('stroke-dashoffset', String(100 - i * 20))
    if (i === 5) {
      const savedWord = await nb.get(`${nb.api}/words/${word.id}`)
      expect(savedWord.learning_status).toBe('reviewing')
      await page.setViewportSize({ width: 320, height: 500 })
    }
    await page
      .getByRole('button', {
        name: i === 5 ? en.studyFlow.finishStage : en.studyFlow.continue,
        exact: true,
      })
      .click()
  }
  await expect(
    page.getByRole('heading', { name: en.studyFlow.completed, exact: true }),
  ).toBeVisible()
  await expect(page.locator('.study-progress [aria-current=step] .lesson-step-copy')).toHaveText(
    en.lessonNotebook.completedStep,
  )
  await expect(page.getByText(en.lessonNotebook.finishedPractice, { exact: true })).toBeVisible()
  await expect(page.locator('.open-book')).toHaveCount(1)
  await expect(rings.nth(3)).toHaveAttribute('stroke-dashoffset', '100')
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(rings.nth(3)).toHaveAttribute('stroke-dashoffset', '0')
  await expect(page.locator('.lesson-step').nth(3).locator('.lesson-step-check')).toHaveCount(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(rings.nth(3)).toHaveCSS('transition-property', 'none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByRole('button', { name: en.lessonNotebook.returnWords, exact: true }).click()
  await page.getByRole('searchbox', { name: en.words.searchPlaceholder }).fill('gatto')
  await expect(page.getByText(en.words.noResults, { exact: true })).toBeVisible()
  await page.getByRole('link', { name: en.lessonHistory.words, exact: true }).click()
  await expect(page.locator('.study-history-entry')).toHaveCount(1)
  await expect(page.locator('.study-history-entry')).toContainText('gatto')
  const days = await nb.get(`${nb.api}/stats/daily`)
  expect(days.at(-1).learned).toBeGreaterThan(0)
  await page.goto(`${nb.base}/study/vocabulary?word=${word.id}&mode=review`)
  await expect(page.getByRole('button', { name: en.studyFlow.begin, exact: true })).toBeVisible()
  await expect(page.locator('.study-progress')).toContainText('0/5')
  await expect(page.locator('.study-result')).toHaveCount(0)
  expect(errors).toEqual([])
  expect(nativeDialogs).toEqual([])
})

test('word examples highlight noun plurals without marking unrelated words', async ({
  page,
  nb,
}) => {
  let term = 'goat',
    part = 'noun',
    sentences = [
      'The goat is eating grass.',
      'We saw many goats.',
      'Goats produce milk.',
      'A goatskin bag and scapegoats.',
      'She feeds the goats.',
      'My grandfather has a pet goat.',
    ]
  await page.route('**/lessons', (route) =>
    route.fulfill({
      json: {
        id: 9001,
        kind: 'word',
        entry_id: 9001,
        version: 0,
        attempt_id: 'a',
        exercises_ready: true,
        term,
        meaning: 'Örnek anlam',
        level: 'A1',
        part_of_speech: part,
        stage: 'learn',
        completed: false,
        exercise: null,
        progress: {
          arranged: 0,
          written: 0,
          mistakes: 0,
          hints_used: 0,
          answers_revealed: 0,
          recall_correct: 0,
          recall_attempts: 0,
        },
        teaching: {
          overview: 'Kullanım açıklaması.',
          patterns: [],
          usage_note: '',
          common_mistake: '',
        },
        examples: sentences.map((sentence) => ({
          sentence,
          translation: 'Örnek çeviri.',
          collocation: term,
        })),
      },
    }),
  )
  const open = async () => {
    await page.goto(`${nb.base}/study/vocabulary?word=9001&mode=learn`)
    await expect(page.locator('.context-example')).toHaveCount(6)
  }
  await open()
  await expect(page.locator('.lesson-focus-word')).toHaveText([
    'goat',
    'goats',
    'Goats',
    'goats',
    'goat',
  ])
  await expect(page.locator('.context-example blockquote')).toHaveText(sentences)
  for (const example of [
    {
      term: 'child',
      text: 'Children meet a child, not childish words.',
      expected: ['Children', 'child'],
    },
    { term: 'mouse', text: 'Mice and a mouse beside a mousepad.', expected: ['Mice', 'mouse'] },
    { term: 'city', text: 'Cities and a city.', expected: ['Cities', 'city'] },
    { term: 'box', text: 'Boxes and a box beside a boxer.', expected: ['Boxes', 'box'] },
    { term: 'sheep', text: 'Sheep beside a sheepdog.', expected: ['Sheep'] },
  ]) {
    term = example.term
    sentences = Array(6).fill(example.text)
    await open()
    await expect(page.locator('.lesson-focus-word')).toHaveText(
      Array.from({ length: 6 }, () => example.expected).flat(),
    )
    await expect(page.locator('.context-example blockquote')).toHaveText(sentences)
  }
  term = 'play'
  part = 'verb'
  sentences = Array(6).fill('We play; they played yesterday.')
  await open()
  await expect(page.locator('.lesson-focus-word')).toHaveText(Array(6).fill('play'))
  term = 'goat cheese'
  part = 'noun'
  sentences = Array(6).fill('Goat cheese and goats cheese.')
  await open()
  await expect(page.locator('.lesson-focus-word')).toHaveText(Array(6).fill('Goat cheese'))
})

test('lesson retries a quota failure with a temporary model and gives one correction', async ({
  page,
  nb,
}) => {
  const word = await nb.addWord('gatto', 'kedi')
  const selected = (await nb.get('/api/ai/models')).selected_model
  const attempts: { request_id: string; model?: string; token_order: number[] }[] = []
  await page.route('**/lessons/*/actions', (route) => {
    const body = route.request().postDataJSON()
    if (body.action !== 'answer') return route.continue()
    attempts.push(body)
    return attempts.length === 1
      ? route.fulfill({ status: 503, json: { detail: { code: 'quota_exceeded' } } })
      : route.continue()
  })
  await page.setViewportSize({ width: 390, height: 820 })
  await page.goto(`${nb.base}/study/vocabulary?word=${word.id}&mode=learn`)
  await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
  const chosen = page.locator('.study-tile-selected')
  const words = (await shown(page, 'Arrange')).split(' ')
  await choose(page, words.toReversed())
  await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
  await page.getByRole('button', { name: en.lessonNotebook.chooseOtherModel, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: en.lessonNotebook.chooseOtherModel, exact: true })
  await expect(dialog.getByRole('radio', { name: selected, exact: true })).toHaveCount(0)
  await expect(dialog.getByRole('radio').first()).toBeChecked()
  const model = await dialog.locator('.choice-card strong').last().textContent()
  await dialog.getByRole('radio').last().check()
  await dialog.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(
    page.getByRole('button', { name: en.lessonNotebook.tryAgain, exact: true }),
  ).toBeVisible()
  await expect(page.locator('.study-result-reference')).toHaveCount(0)
  await expect(chosen).toHaveCount(words.length)
  expect(attempts[1]).toEqual({ ...attempts[0], model })
  while (await chosen.count()) await chosen.first().click()
  await choose(page, words)
  await page.getByRole('button', { name: en.lessonNotebook.tryAgain, exact: true }).click()
  await expect(page.locator('.study-result-words')).toHaveAttribute('aria-label', words.join(' '))
  expect(attempts[2].model).toBeUndefined()
  expect((await nb.get('/api/ai/models')).selected_model).toBe(selected)
})

test('a missing meaning can be added in the study screen', async ({ page, nb }) => {
  const word = await nb.addWord('gatto', 'kedi')
  // The forms do not save a word without a meaning, so the server's refusal is played here.
  await page.route(
    '**/lessons',
    (route) =>
      route.fulfill({
        status: 422,
        json: { detail: { code: 'missing_meaning', message: 'missing' } },
      }),
    { times: 1 },
  )
  await page.goto(`${nb.base}/study/vocabulary?word=${word.id}&mode=learn`)
  await page.getByRole('button', { name: en.lessonNotebook.addMeaning, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: en.lessonNotebook.addMeaning, exact: true })
  await dialog.getByRole('textbox').fill('erkek kedi')
  await dialog.getByRole('button', { name: en.common.save, exact: true }).click()
  await expect(page.getByRole('button', { name: en.studyFlow.begin, exact: true })).toBeEnabled()
  await expect(page).toHaveURL(new RegExp(`word=${word.id}`))
  expect((await nb.get(`${nb.api}/words/${word.id}`)).meanings).toEqual({ tr: 'erkek kedi' })
})

test('topic lesson opening can be retried in place after a provider error', async ({
  page,
  nb,
}) => {
  const topic = await nb.addTopic('Retry topic opening', 'Practise a grammatical pattern')
  const endpoint = `${nb.api}/lessons`
  const calls: unknown[] = []
  await page.route(endpoint, (route) => {
    calls.push(route.request().postDataJSON())
    return calls.length <= 2
      ? route.fulfill({
          status: 503,
          json: {
            detail: { code: calls.length === 1 ? 'invalid_response' : 'provider_unavailable' },
          },
        })
      : route.continue()
  })
  await page.setViewportSize({ width: 390, height: 820 })
  await page.goto(`${nb.base}/study/topics?mode=learn&topic=${topic.id}`)
  const card = page.locator('.lesson-open-error')
  const retry = card.getByRole('button', { name: en.insights.retry, exact: true })
  // The words and the way out stand on the right page, below or beside the drawing.
  async function expectRetryOnPage() {
    await expect(retry).toBeVisible()
    const text = (await card.getByRole('heading', { level: 1 }).boundingBox())!
    const drawing = (await card.locator('.message-artwork').boundingBox())!
    const button = (await retry.boundingBox())!
    expect(Math.abs(button.x - text.x)).toBeLessThanOrEqual(1)
    const wide = page.viewportSize()!.width > 960
    expect(wide ? text.x : text.y).toBeGreaterThan(
      wide ? drawing.x + drawing.width : drawing.y + drawing.height,
    )
    await expect(
      card.getByRole('button', { name: en.lessonNotebook.chooseOtherModel, exact: true }),
    ).toHaveCount(0)
  }
  await expectRetryOnPage()
  await page.setViewportSize({ width: 1440, height: 900 })
  await retry.click()
  await expectRetryOnPage()
  await retry.click()
  await expect(page.getByRole('heading', { name: topic.title, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: en.studyFlow.begin, exact: true })).toBeEnabled()
  await expect(page).toHaveURL(new RegExp(`mode=learn&topic=${topic.id}$`))
  expect(calls).toEqual(
    Array.from({ length: 3 }, () => ({ topic_id: topic.id, new_attempt: true })),
  )
})

test('topic picker adds in place, filters by level, and starts fresh after reload', async ({
  page,
  nb,
}) => {
  await page.goto(`${nb.base}/study/topics?mode=learn`)
  await page
    .locator('.study-word-actions')
    .getByRole('button', { name: en.topics.add, exact: true })
    .click()
  const form = page.getByRole('dialog').locator('form.entry-form')
  await form.locator('input').first().fill('Topic practice parity')
  await page.getByRole('dialog').getByRole('button', { name: en.common.add, exact: true }).click()
  await expect(form.locator('textarea')).toBeFocused()
  await form.locator('textarea').fill('Practice using a topic in sentences')
  await page.getByRole('dialog').getByRole('button', { name: en.common.add, exact: true }).click()
  await expect(form).toHaveCount(0)
  await expect(page).toHaveURL(/study\/topics\?/)
  const entry = page.locator('.study-picker-fiche').filter({ hasText: 'Topic practice parity' })
  await expect(entry).toBeVisible()
  await page.locator('.study-search-options').getByRole('combobox').click()
  await page.getByRole('option', { name: 'A2', exact: true }).click()
  await expect(entry).toHaveCount(0)
  await page.locator('.study-search-options').getByRole('combobox').click()
  await page.getByRole('option', { name: en.studySelection.allLevels, exact: true }).click()
  await entry.getByRole('button').click()
  await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
  const bank = page.locator('.study-word-bank button')
  await expect(bank.first()).toBeVisible()
  const original = (await bank.allTextContents()).sort()
  // Questions nobody has answered would come back as they are.
  await choose(page, (await shown(page, 'Arrange')).split(' '))
  await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
  await expect(page.locator('.study-progress')).toContainText('1/5')
  const prepared = page.waitForResponse((response) => response.url().endsWith('/exercises'))
  await page.reload()
  expect((await prepared).ok()).toBeTruthy()
  await expect(page.locator('.study-progress')).toContainText('0/5')
  await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
  await expect(bank.first()).toBeVisible()
  expect((await bank.allTextContents()).sort()).not.toEqual(original)
  await expect(page.locator('.study-tile-selected')).toHaveCount(0)

  for (const mode of ['learn', 'review']) {
    await page.goto(`${nb.base}/study/topics?mode=${mode}`)
    await expect(page.getByRole('link', { name: en.lessonHistory.topics })).toBeVisible()
    await page
      .locator('.study-word-actions')
      .getByRole('button', { name: en.topics.add, exact: true })
      .click()
    await expect(form).toBeVisible()
  }
})

test('switching interface language never reopens a completed topic lesson', async ({
  page,
  nb,
}) => {
  const topic = await nb.addTopic('Locale regression', 'Past tense')
  const opening = page.waitForResponse((response) => response.url().endsWith('/lessons'))
  await page.goto(`${nb.base}/study/topics?topic=${topic.id}&mode=learn`)
  const url = `${nb.api}/lessons/${(await (await opening).json()).id}`
  await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
  for (let i = 0; i < 10; i++) {
    if (i < 5) await choose(page, (await shown(page, 'Arrange')).split(' '))
    else await page.locator('textarea.study-writing-input').fill(await shown(page, 'Write'))
    await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
    await page.locator('.study-continue').click()
  }
  await expect(
    page.getByRole('heading', { name: en.studyFlow.completed, exact: true }),
  ).toBeVisible()
  const before = await nb.get(url)
  expect(before.stage).toBe('done')
  const opens: string[] = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/lessons')) opens.push(req.url())
  })
  await changeLanguage(page, 'Türkçe')
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
  const after = await nb.get(url)
  expect(after.stage).toBe('done')
  expect(after.version).toBe(before.version)
  expect(opens).toEqual([])
})

test('editing an active topic requires a progress choice and updates the lesson', async ({
  page,
  nb,
}) => {
  const topic = await nb.addTopic('Active topic', 'Original explanation')
  let lesson = await nb.post(`${nb.api}/lessons`, { topic_id: topic.id })
  lesson = await nb.post(`${nb.api}/lessons/${lesson.id}/exercises`, {
    attempt_id: lesson.attempt_id,
  })
  await nb.post(`${nb.api}/lessons/${lesson.id}/actions`, {
    action: 'next',
    version: lesson.version,
    request_id: crypto.randomUUID(),
  })
  await page.goto(`${nb.base}/topics`)
  await page.locator('.notebook-row-term').filter({ hasText: 'Active topic' }).click()
  await page.locator('.entry-edit').click()
  await page.locator('#topic-edit-form textarea').fill('Updated explanation')
  await page.getByRole('button', { name: en.common.save, exact: true }).click()
  await expect(
    page.getByRole('heading', { name: en.reliability.editTitle, exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('radio', { name: en.reliability.keepProgress, exact: true }),
  ).toBeChecked()
  await page
    .getByRole('dialog', { name: en.reliability.editTitle })
    .getByRole('button', { name: en.common.save, exact: true })
    .click()
  await expect(page.locator('#topic-edit-form')).toHaveCount(0)
  const fresh = await nb.post(`${nb.api}/lessons`, { topic_id: topic.id })
  expect(fresh.meaning).toBe('Updated explanation')
  expect(fresh.stage).toBe('arrange')
})

test('while the exercises are written the lesson says so, and a failure can be tried again', async ({
  page,
  nb,
}) => {
  const word = await nb.addWord('gatto', 'kedi')
  let answer = () => {}
  const waiting = new Promise<void>((resolve) => (answer = resolve))
  let tries = 0
  await page.route('**/lessons/*/exercises', async (route) => {
    if (++tries > 1) return route.continue()
    await waiting
    await route.fulfill({ status: 503, json: { detail: { code: 'provider_busy' } } })
  })
  await page.route('**/lessons', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: { ...(await response.json()), exercises_ready: false },
    })
  })
  await page.goto(`${nb.base}/study/vocabulary?word=${word.id}&mode=learn`)
  const strip = page.locator('.lesson-strip')
  const begin = page.getByRole('button', { name: en.studyFlow.begin, exact: true })
  await expect(strip).toContainText(en.lessonNotebook.practiceWriting)
  await expect(begin).toHaveCount(0)
  answer()
  await expect(strip).toContainText(en.lessonNotebook.practiceFailed)
  await strip.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(strip).toContainText(en.lessonNotebook.practiceReady)
  await expect(begin).toBeEnabled()
})

test('the daily limit pauses the lesson with the sentence that was being written', async ({
  page,
  nb,
}) => {
  const word = await nb.addWord('gatto', 'kedi')
  let limited = false
  await page.route('**/lessons/*/actions', (route) =>
    limited && route.request().postDataJSON().action === 'answer'
      ? route.fulfill({
          status: 429,
          headers: { 'X-AI-Calls-Left': '0' },
          json: { detail: { code: 'daily_ai_limit' } },
        })
      : route.continue(),
  )
  await page.goto(`${nb.base}/study/vocabulary?word=${word.id}&mode=learn`)
  await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
  for (let i = 0; i < 5; i++) {
    await choose(page, (await shown(page, 'Arrange')).split(' '))
    await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
    await page.locator('.study-continue').click()
  }
  await shown(page, 'Write')
  limited = true
  const input = page.locator('.study-writing-input')
  await input.fill('Bozza')
  const answered = page.waitForRequest('**/lessons/*/actions')
  await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
  const lessonUrl = (await answered).url().replace('/actions', '')
  await expect(page.locator('.lesson-strip')).toContainText(en.lessonNotebook.limitTitle)
  await expect(page.locator('.study-way')).toContainText(en.studio.noCallsLeft)
  const pause = page.getByRole('button', { name: en.lessonNotebook.takeBreak, exact: true })
  await expect(pause).toBeVisible()
  // The exact sentence needs no call, so another answer can still be tried.
  await input.press('End')
  await input.pressSequentially('!')
  await expect(pause).toHaveCount(0)
  await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
  await pause.click()
  await expect(page.locator('.study-picker-fiche').first()).toBeVisible()

  // What the server keeps comes back into the field.
  const resumed = await nb.get(new URL(lessonUrl).pathname)
  await page.route('**/lessons', (route) =>
    route.fulfill({ json: { ...resumed, pause: { answer: 'Bozza!', order: [] } } }),
  )
  await page.goto(`${nb.base}/study/vocabulary?word=${word.id}&mode=learn`)
  await expect(input).toHaveValue('Bozza!')
})

test('a right answer in other words also shows the sentence behind the question', async ({
  page,
  nb,
}) => {
  const word = await nb.addWord('gatto', 'kedi')
  let released = () => {}
  const waiting = new Promise<void>((resolve) => (released = resolve))
  await page.route('**/lessons/*/actions', async (route) => {
    const { action } = route.request().postDataJSON()
    if (action === 'next' && (await page.locator('.is-revealed').count())) await waiting
    const response = await route.fetch()
    const lesson = await response.json()
    if (action === 'answer') lesson.exercise.result.another = 'Gatto arrange.'
    await route.fulfill({ response, json: lesson })
  })
  await page.goto(`${nb.base}/study/vocabulary?word=${word.id}&mode=learn`)
  await page.getByRole('button', { name: en.studyFlow.begin, exact: true }).click()
  await choose(page, (await shown(page, 'Arrange')).split(' '))
  await page.getByRole('button', { name: en.lessonNotebook.check, exact: true }).click()
  const another = page.locator('.study-result-reference')
  await expect(another).toContainText(en.lessonNotebook.anotherWay)
  await expect(another).toContainText('Gatto arrange.')
  await page.locator('.study-continue').click()

  await shown(page, 'Arrange')
  await page.getByRole('button', { name: en.studyFlow.reveal, exact: true }).click()
  await page.locator('.study-continue').click()
  await expect(page.locator('.lesson-strip')).toContainText(en.lessonNotebook.questionWriting)
  released()
  await shown(page, 'Arrange')
  await expect(page.locator('.is-revealed')).toHaveCount(0)
})
