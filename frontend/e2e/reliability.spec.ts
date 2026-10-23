import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const en = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'))
const backend = 'http://127.0.0.1:8012'
let cid: number, native: number
const arrange = ['I played football yesterday.', 'She will play chess tomorrow.', 'We play football today.', 'They have played tennis.', 'Although tired, I play basketball.']
const write = ['You play chess.', 'He plays football.', 'We played tennis yesterday.', 'They will play football.', 'I have played basketball.']
test.beforeAll(async ({request}) => {
  const result = await request.post(backend + '/languages', {data: {target: {code:'en',name:'English',native_name:'English'}, native:{code:'tr',name:'Turkish',native_name:'Türkçe'}}})
  expect([201,409]).toContain(result.status())
  const course = result.status() === 201 ? await result.json() : (await (await request.get(backend+'/languages')).json()).find((c: {code:string; native_language:{code:string}; helper_languages:unknown[]}) => c.code === 'en' && c.native_language.code === 'tr' && c.helper_languages.length === 0)
  expect(course).toBeTruthy(); cid = course.id; native = course.native_language.id
})
test('statistics keeps the chart wide on desktop and stacks without overflow on mobile', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/languages/en-tr/stats')
  const chart = page.locator('.insights-chart')
  const progress = page.locator('.insights-progress')
  await expect(chart).toBeVisible()
  for (const days of [7,30,90]) {
    await page.getByRole('button',{name:en.insights.days.replace('{{n}}',String(days)),exact:true}).click()
    const chartBox = (await chart.boundingBox())!
    const progressBox = (await progress.boundingBox())!
    expect(chartBox.width).toBeGreaterThan(progressBox.width)
    expect(chartBox.x + chartBox.width).toBeLessThanOrEqual(progressBox.x)
    expect(Math.abs(chartBox.y - progressBox.y)).toBeLessThan(2)
    expect(chartBox.height).toBeLessThan(500)
    const detailsBox = (await page.locator('.insights-lower').boundingBox())!
    expect(detailsBox.y - chartBox.y - chartBox.height).toBeGreaterThanOrEqual(20)
    expect(detailsBox.y - chartBox.y - chartBox.height).toBeLessThanOrEqual(24)
  }
  await page.screenshot({path:'../output/playwright/stats-layout-desktop.png',fullPage:true})
  await page.setViewportSize({width:390,height:844})
  const chartBox = (await chart.boundingBox())!
  const progressBox = (await progress.boundingBox())!
  expect(progressBox.y).toBeGreaterThanOrEqual(chartBox.y + chartBox.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
  await page.screenshot({path:'../output/playwright/stats-layout-mobile.png',fullPage:true})
})

test('partial lesson resumes, completes, and updates statistics', async ({page, request}) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  const nativeDialogs: string[] = []; page.on('dialog', dialog => {nativeDialogs.push(dialog.type()); void dialog.dismiss()})
  const word = await (await request.post(`${backend}/languages/${cid}/words`, {data:{term:'play',part_of_speech:'verb',level:'A1',meanings:[{language_id:native,value:'oynamak'}]}})).json()
  await page.goto(`/languages/en-tr/study/vocabulary?word=${word.id}&mode=learn`)
  await page.getByRole('button', {name:en.studyFlow.begin,exact:true}).click()
  for (let i=0;i<arrange.length;i++) {
    for (const token of arrange[i].split(' ')) await page.locator('.study-word-bank button').filter({hasText: new RegExp('^'+token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')}).click()
    await page.getByRole('button',{name:en.studio.check,exact:true}).click()
    await expect(page.locator('.study-progress')).toContainText(`${i+1}/5`)
    if(i===0) {
      await page.reload(); await expect(page.locator('.study-progress')).toContainText('1/5')
      const restart = page.getByRole('button',{name:en.reliability.restart,exact:true})
      await restart.click()
      const dialog = page.getByRole('dialog',{name:en.reliability.restart,exact:true})
      await expect(dialog).toBeVisible()
      await expect(dialog).toContainText(en.reliability.restartConfirm)
      await dialog.getByRole('button',{name:en.common.cancel,exact:true}).click()
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('.study-progress')).toContainText('1/5')
      await restart.click()
      await expect(dialog).toBeVisible()
      await page.screenshot({path:'../output/playwright/lesson-restart-confirm.png',fullPage:true})
      await dialog.getByRole('button',{name:en.reliability.restart,exact:true}).click()
      await page.getByRole('button',{name:en.studyFlow.begin,exact:true}).click()
      await expect(page.locator('.study-progress')).toContainText('0/5')
      for (const token of arrange[0].split(' ')) await page.locator('.study-word-bank button').filter({hasText:new RegExp('^'+token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')}).click()
      await page.getByRole('button',{name:en.studio.check,exact:true}).click()
      await expect(page.locator('.study-progress')).toContainText('1/5')
    }
  }
  for (const sentence of write) {
    await page.locator('textarea.study-writing-input').fill(sentence)
    const response = page.waitForResponse(r => r.url().endsWith('/actions') && r.request().method()==='POST')
    await page.getByRole('button',{name:en.studio.check,exact:true}).click(); expect((await response).ok()).toBeTruthy()
  }
  await expect(page.getByRole('heading',{name:en.studyFlow.completed,exact:true})).toBeVisible()
  const days = await (await request.get(`${backend}/languages/${cid}/stats/daily`)).json()
  expect(days.at(-1).learned).toBeGreaterThan(0)
  expect(errors).toEqual([])
  expect(nativeDialogs).toEqual([])
})
test('dirty topic draft survives canceling close and is discarded explicitly', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.goto('/languages/en-tr/topics')
  await page.getByRole('button',{name:en.topics.add,exact:false}).first().click()
  const form = page.locator('#topic-add-form')
  await form.locator('input').first().fill('Unsaved draft')
  await page.keyboard.press('Escape')
  await expect(page.getByText(en.reliability.unsaved, {exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.reliability.stay,exact:true}).click()
  await expect(form.locator('input').first()).toHaveValue('Unsaved draft')
  await page.getByRole('button',{name:en.common.cancel,exact:true}).click()
  await page.getByRole('button',{name:en.reliability.leave,exact:true}).click()
  await expect(form).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})
test('settings starts with the study assistant without data or backup controls', async ({page}) => {
  await page.goto('/settings')
  await expect(page.locator('.studio-settings > header:first-child').getByRole('heading',{name:en.studio.aiTitle,exact:true})).toBeVisible()
  await expect(page.locator('.studio-settings input[type=checkbox],.studio-settings input[type=file],.studio-settings a[download]')).toHaveCount(0)
  await expect(page.getByRole('navigation',{name:en.studio.aiTitle,exact:true})).toBeVisible()
  await page.screenshot({path:'../output/playwright/settings-simplified.png',fullPage:true})
})

test('editing an active topic requires a progress choice and updates the lesson', async ({page, request}) => {
  const topic = await (await request.post(`${backend}/languages/${cid}/topics`, {data:{title:'Active topic',description:'Original explanation'}})).json()
  let lesson = await (await request.post(`${backend}/languages/${cid}/learning-path/lessons`, {data:{topic_id:topic.id}})).json()
  lesson = await (await request.post(`${backend}/languages/${cid}/learning-path/lessons/${lesson.id}/actions`, {data:{action:'next',revision:lesson.revision,request_id:crypto.randomUUID()}})).json()
  await page.goto('/languages/en-tr/topics')
  await page.locator('.notebook-row-term').filter({hasText:'Active topic'}).click()
  await page.locator('.entry-edit').click()
  await page.locator('#topic-edit-form textarea').fill('Updated explanation')
  await page.getByRole('button',{name:en.common.save,exact:true}).click()
  await expect(page.getByRole('heading',{name:en.reliability.editTitle,exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.reliability.keepProgress,exact:true}).click()
  await expect(page.locator('#topic-edit-form')).toHaveCount(0)
  const fresh = await (await request.post(`${backend}/languages/${cid}/learning-path/lessons/${lesson.id}/open`)).json()
  expect(fresh.content.meaning).toBe('Updated explanation'); expect(fresh.stage).toBe(1)
})
test('temporary reading warns on exit and explicit finish adds only metadata', async ({page,request}) => {
  await request.patch(backend+'/settings/privacy',{data:{record_practice_activity:true}})
  const before = await (await request.get(`${backend}/languages/${cid}/stats/daily`)).json()
  await page.goto('/languages/en-tr/study/reading')
  await page.getByRole('button',{name:en.reading.own,exact:false}).click()
  await page.locator('textarea').first().fill('A short private text.')
  await page.getByRole('button',{name:en.reading.start,exact:false}).click()
  await expect(page.locator('.reading-passage')).toContainText('A short private text.')
  await page.locator('.studio-back, .reading-back').first().click()
  await expect(page.getByText(en.reliability.leaveHint,{exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.reading.return,exact:true}).click()
  await page.getByRole('button',{name:en.reading.finish,exact:true}).click()
  await expect(page).toHaveURL(/\/study$/)
  const after = await (await request.get(`${backend}/languages/${cid}/stats/daily`)).json()
  expect(after.at(-1).practiced).toBe(before.at(-1).practiced+1)
})


test('notebook organizer only supports deleting and ordering', async ({page}) => {
  await page.goto('/languages')
  await page.getByRole('button', {name:en.languages.manage, exact:true}).click()
  const cards = page.locator('.notebook-organizer-card')
  await expect(cards).toHaveCount(1)
  await expect(cards.locator('.notebook-organizer-edit')).toHaveCount(0)
  await expect(cards.locator('.notebook-organizer-delete')).toHaveCount(1)
  await expect(cards.locator('.notebook-organizer-grip')).toHaveCount(1)
  await page.screenshot({path:'../output/playwright/notebook-organizer-hardening.png',fullPage:true})
})

test('late topic suggestion does not overwrite edits made while waiting', async ({page}) => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/topics/suggest', async route => {
    await gate
    await route.fulfill({json:{description:'Generated description',level:'A1',model:'test'}})
  })
  await page.goto('/languages/en-tr/topics')
  await page.getByRole('button',{name:en.topics.add,exact:false}).first().click()
  const form = page.locator('#topic-add-form')
  await form.locator('input').first().fill('Original topic')
  const pending = page.waitForRequest('**/topics/suggest')
  await form.getByRole('button',{name:en.words.suggest,exact:true}).click()
  await pending
  await form.locator('textarea').fill('My own explanation typed while waiting')
  const response = page.waitForResponse('**/topics/suggest')
  release(); await response
  await expect(form.getByRole('button',{name:en.words.suggest,exact:true})).toBeEnabled()
  await expect(form.locator('textarea')).toHaveValue('My own explanation typed while waiting')
})


test('late word details cannot replace a meaning typed while waiting', async ({page}) => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/words/suggest', route => route.fulfill({json:{senses:[{part_of_speech:'verb',meanings:{[native]:'oynamak'}}],model:'test',source:'ai'}}))
  await page.route('**/words/suggest/details', async route => {
    await gate
    await route.fulfill({json:{part_of_speech:'verb',phonetic:'/play/',level:'A1',example_sentence:'I play.',model:'test',source:'ai'}})
  })
  await page.goto('/languages/en-tr/words')
  await page.getByRole('button',{name:en.words.add,exact:false}).first().click()
  const form = page.locator('form.entry-form')
  await form.locator('input').first().fill('play')
  const pending = page.waitForRequest('**/words/suggest/details')
  await form.getByRole('button',{name:en.words.suggest,exact:true}).click()
  await pending
  await form.locator('input').nth(1).fill('My edited meaning')
  const response = page.waitForResponse('**/words/suggest/details')
  release(); await response
  await expect(form.getByRole('button',{name:en.words.suggest,exact:true})).toBeEnabled()
  await expect(form.locator('input').nth(1)).toHaveValue('My edited meaning')
})

test('topic pages navigate across boundaries without loading the full list', async ({page,request}) => {
  for (let i=0;i<12;i++) await request.post(`${backend}/languages/${cid}/topics`,{data:{title:`Paged ${String(i).padStart(2,'0')}`}})
  const listRequests: string[] = []
  page.on('request',req => {if (req.url() === `${backend}/languages/${cid}/topics` && req.method() === 'GET') listRequests.push(req.url())})
  await page.goto('/languages/en-tr/topics')
  await page.getByRole('searchbox').fill('Paged')
  await expect(page.locator('.notebook-list > li')).toHaveCount(10)
  await page.locator('.notebook-list > li').last().getByRole('button',{name:en.words.preview,exact:true}).click()
  await page.getByRole('button',{name:en.editor.next,exact:true}).click()
  await expect(page.locator('.entry-dialog')).toContainText('Paged 10')
  expect(listRequests).toEqual([])
})


test('lost completion response can be retried without a second event or blank session', async ({page,request}) => {
  const errors:string[] = []; page.on('pageerror',error => errors.push(error.message))
  await request.patch(backend+'/settings/privacy',{data:{record_practice_activity:true}})
  const before = await (await request.get(`${backend}/languages/${cid}/stats/daily`)).json()
  let lost = false
  await page.route('**/practice/*/actions',async route => {
    if (route.request().postDataJSON().action === 'finish' && !lost) {
      lost = true
      const response = await route.fetch()
      expect(response.ok()).toBeTruthy()
      await route.abort('failed')
    } else await route.continue()
  })
  await page.goto('/languages/en-tr/study/writing')
  await page.getByRole('button',{name:en.reading.own,exact:false}).click()
  await page.locator('textarea').first().fill('Private writing material.')
  await page.getByRole('button',{name:en.studio.start,exact:true}).click()
  const finish = page.getByRole('button',{name:en.studio.finish,exact:true})
  await finish.click()
  await expect(page.getByRole('button',{name:en.insights.retry,exact:true})).toBeVisible()
  await finish.click()
  await expect(page).toHaveURL(/\/study$/)
  const after = await (await request.get(`${backend}/languages/${cid}/stats/daily`)).json()
  expect(after.at(-1).practiced).toBe(before.at(-1).practiced+1)
  expect(errors).toEqual([])
})
