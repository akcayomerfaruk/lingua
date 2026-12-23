import { en, expect, test } from './notebook'
import { installVoiceHarness, voiceEvent, voiceSamples } from './voiceHarness'

// Sound, mute, reconnecting and stopping. The microphone and the provider are played by the harness.

test('voice keeps one transcript, separates utterances, mutes, drains, corrects and archives its review', async ({
  page,
  nb,
}) => {
  await installVoiceHarness(page)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto(`${nb.base}/study/speaking`)
  await page.getByRole('button', { name: en.studio.start.speaking, exact: true }).click()
  await expect(page.locator('.voice-panel')).toBeVisible()
  await page.getByRole('button', { name: en.speaking.start, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.listening)
  await voiceSamples(page, 0.06, 20)
  await voiceSamples(page, 0, 12)
  await voiceSamples(page, 0.06, 20)
  await voiceEvent(page, {
    inputTranscription: { text: 'I like working in the park.', finished: true },
  })
  await voiceSamples(page, 0, 40)
  await voiceSamples(page, 0.06, 80)
  await voiceEvent(page, {
    inputTranscription: { text: 'It is quiet and pleasant.', finished: true },
  })
  await voiceEvent(page, {
    outputTranscription: { text: 'That sounds interesting!', finished: true },
    turnComplete: true,
  })
  await expect(page.locator('.chat-message.is-user')).toHaveCount(2)
  await expect(page.locator('.chat-message.is-partner')).toHaveCount(1)
  await expect(page.locator('.voice-pending')).toHaveCount(0)
  await page.getByRole('button', { name: en.speaking.mute, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.paused)
  await voiceSamples(page, 0.06, 100)
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { voiceTracks: { enabled: boolean }[] }).voiceTracks.at(-1)!.enabled,
    ),
  ).toBeFalsy()
  await page.locator('.voice-edit').first().click()
  await page.getByRole('dialog').locator('textarea').fill('I like walking in the park.')
  await page.getByRole('dialog').getByRole('button', { name: en.common.save, exact: true }).click()
  await expect(page.locator('.chat-message.is-user').first()).toContainText('walking')
  await expect(page.locator('.chat-message.is-user').first()).toContainText(en.speaking.edited)
  await page.getByRole('button', { name: en.chat.analyze, exact: true }).click()
  await expect(page.locator('#voice-review-title')).toBeFocused()
  await expect(page.locator('.chat-review')).toContainText(en.speaking.textOnly)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  const voiceControls = (await page.locator('.voice-controls').boundingBox())!
  const transcript = (await page.getByRole('log').boundingBox())!
  expect(voiceControls.y + voiceControls.height).toBeLessThanOrEqual(transcript.y)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('button', { name: en.speaking.finish, exact: true }).click()
  await page.getByRole('dialog').getByRole('checkbox').check()
  const finishIds: string[] = []
  await page.route('**/practice/*/actions', async (route) => {
    const body = route.request().postDataJSON()
    if (body.action === 'archive_finish') {
      expect(body.speaking_duration_ms).toBe(1056)
      finishIds.push(body.request_id)
      if (finishIds.length === 1) {
        await route.fetch()
        await route.abort('failed')
        return
      }
    }
    await route.continue()
  })
  await page.getByRole('button', { name: en.reading.history.finishAction, exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('checkbox')).toBeDisabled()
  await page.getByRole('button', { name: en.reading.history.finishAction, exact: true }).click()
  expect(finishIds).toHaveLength(2)
  expect(finishIds[0]).toBe(finishIds[1])
  await expect(page).toHaveURL(/\/speaking\/history$/)
  const archived = page.getByRole('link', { name: 'Deniz günü', exact: true })
  await expect(archived.locator('.study-history-meta')).toContainText('You spoke for 1 sec')
  await archived.click()
  await expect(page.locator('.voice-controls')).toHaveCount(0)
  await expect(page.locator('.chat-review')).toBeVisible()
})

test('voice releases an early closed connection without claiming to listen', async ({
  page,
  nb,
}) => {
  await installVoiceHarness(page, true)
  await page.goto(`${nb.base}/study/speaking`)
  await page.getByRole('button', { name: en.studio.start.speaking, exact: true }).click()
  await page.getByRole('button', { name: en.speaking.start, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.error)
  expect(
    await page.evaluate(() =>
      (window as unknown as { voiceTracks: { stopped: boolean }[] }).voiceTracks.every(
        (t) => t.stopped,
      ),
    ),
  ).toBeTruthy()
  await page.route('**/practice/*/live-token*', (route) =>
    route.fulfill({ status: 503, json: { detail: { code: 'missing_key' } } }),
  )
  await page.getByRole('button', { name: en.insights.retry, exact: true }).click()
  await expect(page.locator('.voice-controls')).toContainText(en.studio.errors.missing_key)
  expect(
    await page.evaluate(() =>
      (window as unknown as { voiceTracks: { stopped: boolean }[] }).voiceTracks.every(
        (t) => t.stopped,
      ),
    ),
  ).toBeTruthy()
})

test('live playback locks a reply rate, schedules chunks without gaps and mutes only the output', async ({
  page,
  nb,
}) => {
  await installVoiceHarness(page)
  await page.goto(`${nb.base}/study/speaking`)
  await page.getByRole('button', { name: en.studio.start.speaking, exact: true }).click()
  const output = page.getByRole('group', { name: en.audioPlayer.liveOutput, exact: true })
  await expect(output.locator('.notebook-speed-buttons button')).toHaveCount(7)
  await output.getByRole('button', { name: '2×', exact: true }).click()
  await page.getByRole('button', { name: en.speaking.start, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.listening)
  const audio = btoa(String.fromCharCode(...new Uint8Array(4800))) // .1 s at 24 kHz
  await voiceEvent(page, { modelTurn: { parts: [{ inlineData: { data: audio } }] } })
  await output.getByRole('button', { name: '0.5×', exact: true }).click()
  await voiceEvent(page, {
    modelTurn: { parts: [{ inlineData: { data: audio } }] },
    turnComplete: true,
  })
  expect(
    await page.evaluate(() => (window as unknown as { voiceRates: number[] }).voiceRates),
  ).toEqual([2, 2])
  expect(
    await page.evaluate(() => (window as unknown as { voiceStarts: number[] }).voiceStarts),
  ).toEqual([0, 0.05])
  await output.getByRole('button', { name: en.audioPlayer.mute, exact: true }).click()
  expect(
    await page.evaluate(() => {
      const w = window as unknown as {
        voiceGains: { gain: { value: number } }[]
        voiceTracks: { enabled: boolean }[]
      }
      return { gain: w.voiceGains[0].gain.value, mic: w.voiceTracks.at(-1)!.enabled }
    }),
  ).toEqual({ gain: 0, mic: true })
  await voiceEvent(page, {
    modelTurn: { parts: [{ inlineData: { data: audio } }] },
    turnComplete: true,
  })
  expect(
    await page.evaluate(() => (window as unknown as { voiceRates: number[] }).voiceRates),
  ).toEqual([2, 2, 0.5])
  await output.getByRole('button', { name: en.audioPlayer.unmute, exact: true }).click()
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { voiceGains: { gain: { value: number } }[] }).voiceGains[0].gain
          .value,
    ),
  ).toBe(1)
  await page.setViewportSize({ width: 320, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.getByRole('button', { name: en.speaking.pauseCall, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.idle)
})

test('voice retains failed records, resets playback on restart and binds word lookup to the transcript', async ({
  page,
  nb,
}) => {
  await installVoiceHarness(page)
  await page.goto(`${nb.base}/study/speaking`)
  await page.getByRole('button', { name: en.studio.start.speaking, exact: true }).click()
  await page.getByRole('button', { name: en.speaking.start, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.listening)
  let fail = true
  await page.route('**/practice/*/actions', async (route) => {
    if (route.request().postDataJSON().action === 'transcript' && fail) {
      await route.fulfill({ status: 503, json: { detail: { code: 'provider_unavailable' } } })
      return
    }
    await route.continue()
  })
  await voiceEvent(page, { inputTranscription: { text: 'I enjoy reading books.', finished: true } })
  await expect(page.locator('.voice-pending')).toContainText('1')
  const audio = btoa(String.fromCharCode(...new Uint8Array(4800)))
  await voiceEvent(page, {
    outputTranscription: { text: 'An interesting choice.', finished: true },
    modelTurn: { parts: [{ inlineData: { data: audio } }, { inlineData: { data: audio } }] },
    turnComplete: true,
  })
  await expect(page.locator('.voice-pending')).toContainText('2')
  fail = false
  await page
    .locator('.voice-pending')
    .getByRole('button', { name: en.insights.retry, exact: true })
    .click()
  await expect(page.locator('.voice-pending')).toHaveCount(0)
  await page.getByRole('button', { name: en.speaking.pauseCall, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.idle)
  await expect(page.locator('.chat-message.is-partner')).toContainText(en.speaking.interrupted)
  await page.getByRole('button', { name: en.speaking.start, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.listening)
  await voiceEvent(page, { modelTurn: { parts: [{ inlineData: { data: audio } }] } })
  expect(
    await page.evaluate(() => (window as unknown as { voiceStarts: number[] }).voiceStarts.at(-1)),
  ).toBe(0)
  await page.getByRole('button', { name: en.speaking.mute, exact: true }).click()
  await expect(page.locator('.voice-pending')).toHaveCount(0)
  await page.getByRole('button', { name: en.speaking.interrupt, exact: true }).click()
  let bound = false
  await page.route('**/practice/*/explain', async (route) => {
    const body = route.request().postDataJSON()
    bound = !!body.message_id && body.selection === 'interesting' && body.message_revision >= 1
    await route.fulfill({
      json: {
        explanation: 'İlgi çekici.',
        reliable: false,
        kind: 'word',
        term: '',
        meaning: '',
        token: null,
        existing_id: null,
      },
    })
  })
  await page
    .locator('.chat-message.is-partner [data-message-id]')
    .first()
    .evaluate((el) => {
      const node = el.firstChild!,
        start = node.textContent!.indexOf('interesting'),
        range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, start + 11)
      window.getSelection()!.removeAllRanges()
      window.getSelection()!.addRange(range)
    })
  await page.getByRole('button', { name: en.reading.explain, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('İlgi çekici.')
  expect(bound).toBeTruthy()
})

test('voice resumes a provider session without unmuting and drains final recognition on stop', async ({
  page,
  nb,
}) => {
  await installVoiceHarness(page)
  await page.goto(`${nb.base}/study/speaking`)
  await page.getByRole('button', { name: en.studio.start.speaking, exact: true }).click()
  await page.getByRole('button', { name: en.speaking.start, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.listening)
  await page.getByRole('button', { name: en.speaking.mute, exact: true }).click()
  await page.evaluate(() => {
    const w = window as unknown as {
      voiceConnections: { options: { callbacks: { onmessage: (event: unknown) => void } } }[]
    }
    w.voiceConnections.at(-1)!.options.callbacks.onmessage({
      sessionResumptionUpdate: { resumable: true, newHandle: 'resume-test' },
      goAway: { timeLeft: '2s' },
    })
  })
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { voiceConnections: unknown[] }).voiceConnections.length,
      ),
    )
    .toBe(2)
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.paused)
  expect(
    await page.evaluate(() => {
      const w = window as unknown as {
        voiceTracks: { enabled: boolean }[]
        voiceConnections: {
          options: { config: { sessionResumption: { handle: string } } }
          inputs: unknown[]
        }[]
      }
      return {
        enabled: w.voiceTracks.at(-1)!.enabled,
        handle: w.voiceConnections.at(-1)!.options.config.sessionResumption.handle,
        inputs: w.voiceConnections.at(-1)!.inputs.length,
      }
    }),
  ).toEqual({ enabled: false, handle: 'resume-test', inputs: 0 })
  await page.evaluate(() => {
    const w = window as unknown as {
      voiceConnections: { options: { callbacks: { onerror: () => void } } }[]
    }
    w.voiceConnections.at(-1)!.options.callbacks.onerror()
  })
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { voiceConnections: unknown[] }).voiceConnections.length,
      ),
    )
    .toBe(3)
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.paused)
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { voiceTracks: { enabled: boolean }[] }).voiceTracks.at(-1)!.enabled,
    ),
  ).toBeFalsy()
  await page.getByRole('button', { name: en.speaking.unmute, exact: true }).click()
  await voiceEvent(page, {
    outputTranscription: { text: 'This reply was interrupted.', finished: true },
    interrupted: true,
    turnComplete: true,
  })
  await expect(page.locator('.chat-message.is-partner')).toContainText(en.speaking.interrupted)
  await voiceEvent(page, { inputTranscription: { text: 'A legacy sentence.' } })
  await voiceEvent(page, { outputTranscription: { text: 'I understand.' }, turnComplete: true })
  await expect(page.locator('.voice-pending')).toHaveCount(0)
  await expect(page.locator('.chat-message.is-user').first()).toContainText('A legacy sentence.')
  await voiceEvent(page, { inputTranscription: { text: 'The last sentence.', finished: false } })
  await page.getByRole('button', { name: en.speaking.pauseCall, exact: true }).click()
  await expect(page.locator('.voice-status')).toContainText(en.speaking.phases.idle)
  await expect(page.locator('.voice-pending')).toHaveCount(0)
  await expect(page.locator('.chat-message.is-user').last()).toContainText('The last sentence.')
  await expect(page.getByText(en.speaking.partial, { exact: true })).toHaveCount(0)
})
