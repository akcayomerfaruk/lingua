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
test('study journal keeps daily details first, a wide chart and all periods visible on mobile', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000})
  await page.addInitScript(() => localStorage.setItem('lingua.uiLang','tr'))
  await page.route('**/stats/daily', route => route.fulfill({json:[]}))
  await page.route('**/stats/activity?*',route => route.fulfill({json:{
    day:new URL(route.request().url()).searchParams.get('day'),
    learned_words:[],reviewed_words:[],learned_topics:[],reviewed_topics:[],practice_modes:[],
  }}))
  await page.goto('/languages/en-tr/stats')
  const tr = JSON.parse(readFileSync(new URL('../src/i18n/tr.json', import.meta.url), 'utf8'))
  const chart = page.locator('.insights-chart')
  const bars = chart.locator('.insights-bar-day')
  const progress = page.locator('.insights-progress')
  await expect(chart).toBeVisible()
  const today = bars.last()
  const previous = bars.nth(5)
  await expect(today).toHaveAttribute('aria-pressed','true')
  await expect(today).toHaveCSS('background-color','rgba(227, 235, 221, 0.72)')
  await expect(today).toHaveAttribute('tabindex','0')
  await expect(previous).toHaveAttribute('tabindex','-1')
  await chart.screenshot({path:'../output/playwright/journal-rhythm-7-empty-1440.png'})
  await today.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(previous).toBeFocused()
  await expect(previous).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.insights-day time')).toHaveAttribute('datetime',(await previous.getAttribute('data-day'))!)
  await expect(page.locator('.insights-calendar-grid button.is-selected')).toHaveAttribute('aria-label',(await previous.getAttribute('aria-label'))!)
  await page.keyboard.press('ArrowRight')
  await expect(today).toBeFocused()
  await expect(today).toHaveAttribute('aria-pressed','true')

  const barWidth = (await today.boundingBox())!.width
  await today.hover({position:{x:Math.floor(barWidth)-2,y:40}})
  const tip = chart.locator('.insights-chart-tooltip')
  await expect(tip).toHaveText((await today.getAttribute('aria-label'))!)
  await expect(tip).toContainText('0 öğrenilen, 0 tekrar edilen, 0 çalışma.')
  const chartRect = (await chart.boundingBox())!
  const barRect = (await today.boundingBox())!
  const tipRect = (await tip.boundingBox())!
  expect(tipRect.x).toBeGreaterThanOrEqual(chartRect.x)
  expect(tipRect.x + tipRect.width).toBeLessThan(barRect.x + barRect.width - 2)
  expect(tipRect.y + tipRect.height).toBeLessThanOrEqual(chartRect.y + chartRect.height)
  await previous.click()
  await expect(previous).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.insights-day time')).toHaveAttribute('datetime',(await previous.getAttribute('data-day'))!)
  await expect(page.getByRole('heading',{name:tr.insights.restDay,exact:true})).toBeVisible()
  const calendarHeight = (await page.locator('.insights-calendar').boundingBox())!.height
  await page.locator('.insights-calendar-grid button').filter({hasText:/^1$/}).click()
  await page.getByRole('button',{name:tr.insights.prevDay,exact:true}).click()
  const selectedDay = await page.locator('.insights-day time').getAttribute('datetime')
  const selectedDate = new Date(`${selectedDay}T12:00:00`)
  await expect(page.locator('.insights-month-nav h3')).toHaveText(selectedDate.toLocaleDateString('tr',{month:'long',year:'numeric'}))
  await expect(page.locator('.insights-calendar-grid button.is-selected')).toHaveText(String(selectedDate.getDate()))
  expect((await page.locator('.insights-calendar').boundingBox())!.height).toBe(calendarHeight)
  for (const days of [7,30,90]) {
    await page.getByRole('button',{name:tr.insights.days.replace('{{n}}',String(days)),exact:true}).click()
    const chartBox = (await chart.boundingBox())!
    const progressBox = (await progress.boundingBox())!
    expect(chartBox.width).toBeGreaterThan(progressBox.width)
    expect(chartBox.x + chartBox.width).toBeLessThanOrEqual(progressBox.x)
    expect(Math.abs(chartBox.y - progressBox.y)).toBeLessThan(2)
    expect(chartBox.height).toBeCloseTo(progressBox.height, 0)
    expect(chartBox.height).toBeCloseTo(chartRect.height, 0)
    expect((await page.locator('.insights-day').boundingBox())!.height).toBeCloseTo(calendarHeight, 0)
    const detailsBox = (await page.locator('.insights-lower').boundingBox())!
    expect(chartBox.y - detailsBox.y - detailsBox.height).toBeGreaterThanOrEqual(20)
    expect(chartBox.y - detailsBox.y - detailsBox.height).toBeLessThanOrEqual(30)
    await expect(bars).toHaveCount(days)
    await expect(chart.locator('.insights-bar-pair i')).toHaveCount(0)
    await expect(chart.locator('.insights-chart-scale span')).toHaveText(['1','0'])
    await expect(chart.locator('.insights-chart-scale')).toHaveCSS('font-variant-numeric','lining-nums tabular-nums')
    await expect(chart.getByText('Bu dönemde henüz çalışma kaydı yok.',{exact:true})).toHaveCount(0)
    await expect(chart.locator('.insights-recorded-days')).toBeEmpty()
    const visibleLabels = bars.locator('.insights-bar-label:not(:empty)')
    if (days === 7) await expect(visibleLabels).toHaveCount(7)
    if (days === 30) {
      await expect(visibleLabels).toHaveCount(7)
      await expect(bars.last().locator('.insights-bar-label')).not.toBeEmpty()
    }
    if (days === 90) {
      const labeledDays = await visibleLabels.evaluateAll(labels => labels.map(label => label.parentElement?.dataset.day))
      expect(labeledDays.length).toBeGreaterThanOrEqual(2)
      expect(labeledDays.every(day => day?.endsWith('-01'))).toBeTruthy()
    }
    const range = (await page.locator('.insights-segments').boundingBox())!
    const toolbar = (await page.locator('.insights-toolbar').boundingBox())!
    expect(Math.abs(range.x + range.width - toolbar.x - toolbar.width)).toBeLessThan(2)
  }
  await expect(page.locator('.insights-metrics > div').first().locator('small')).toHaveCount(0)
  await expect(page.locator('.insights-metrics strong').first()).toHaveCSS('font-variant-numeric', 'lining-nums tabular-nums')
  await page.screenshot({path:'../output/playwright/stats-layout-desktop.png',fullPage:true})
  await page.setViewportSize({width:390,height:844})
  const chartBox = (await chart.boundingBox())!
  const progressBox = (await progress.boundingBox())!
  expect(progressBox.y).toBeGreaterThanOrEqual(chartBox.y + chartBox.height)
  const detailsBox = (await page.locator('.insights-lower').boundingBox())!
  expect(detailsBox.y + detailsBox.height).toBeLessThan(chartBox.y)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
  await page.screenshot({path:'../output/playwright/stats-layout-mobile.png',fullPage:true})

  // A record outside seven days populates the longer period without moving the graph.
  await page.unroute('**/stats/daily')
  const olderDay = await page.evaluate(() => {
    const date = new Date()
    date.setDate(date.getDate() - 10)
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
  })
  await page.route('**/stats/daily',route => route.fulfill({json:[{day:olderDay,learned:4,reviewed:0,practiced:0}]}))
  await page.reload()
  await expect(bars).toHaveCount(7)
  await expect(chart.locator('.insights-bar-pair i')).toHaveCount(0)
  const emptyHeight = (await chart.boundingBox())!.height
  await chart.screenshot({path:'../output/playwright/journal-rhythm-7-empty-390.png'})
  await page.getByRole('button',{name:tr.insights.days.replace('{{n}}','30'),exact:true}).click()
  await expect(bars).toHaveCount(30)
  await expect(chart.locator('.insights-bar-pair i')).toHaveCount(1)
  await expect(chart.locator('.insights-recorded-days')).toHaveText(tr.insights.recordedDays.replace('{{n}}','1'))
  expect((await chart.boundingBox())!.height).toBeCloseTo(emptyHeight, 0)
  await chart.screenshot({path:'../output/playwright/journal-rhythm-30-390.png'})

  // Older activity survives even when its stable entry identity is unavailable.
  const day = await page.evaluate(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
  })
  await page.unroute('**/stats/daily')
  const yesterday = await page.evaluate(() => {
    const now = new Date()
    now.setDate(now.getDate() - 1)
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
  })
  await page.route('**/stats/daily',route => route.fulfill({json:[{day,learned:4,reviewed:0,practiced:0},{day:yesterday,learned:4,reviewed:0,practiced:0}]}))
  await page.reload()
  await expect(page.locator('.journal-history-note')).toHaveText(tr.insights.unavailableEntries.replace('{{n}}','4'))
  await expect(page.getByRole('heading',{name:tr.insights.restDay,exact:true})).toHaveCount(0)
  await expect(page.locator('.insights-word-groups .journal-count').first()).toHaveText('4')
  const bar = page.locator('.insights-bar-day').last()
  const barBox = (await bar.boundingBox())!
  const valueBox = (await bar.locator('.insights-bar-pair .learned').boundingBox())!
  expect(Math.abs(barBox.x + barBox.width/2 - valueBox.x - valueBox.width/2)).toBeLessThan(1)
  await expect(page.locator('.insights-metrics > div').first().locator('small')).toHaveCount(0)
  for (const days of [30,90]) {
    await page.getByRole('button',{name:tr.insights.days.replace('{{n}}',String(days)),exact:true}).click()
    await expect(page.locator('.insights-bar-day')).toHaveCount(days)
    expect(await page.locator('.insights-chart-scroll').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  const previousBar = page.locator('.insights-bar-day').nth(88)
  await previousBar.evaluate(el => el.scrollIntoView({block:'center'}))
  const chartTop = (await chart.boundingBox())!.y
  await previousBar.click()
  await expect(previousBar).toHaveAttribute('aria-pressed','true')
  expect((await chart.boundingBox())!.y).toBeCloseTo(chartTop, 0)
})

test('word practice starts fresh, restarts, completes, and updates statistics', async ({page, request}) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string,unknown>
    w.lessonSpeech = []
    w.SpeechSynthesisUtterance = class {text:string;rate=1;constructor(text:string){this.text=text}}
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      getVoices:()=>[{lang:'en-US',name:'Test Natural',default:true}],addEventListener(){},removeEventListener(){},
      speak(utterance:unknown){(w.lessonSpeech as unknown[]).push(utterance)},cancel(){},pause(){},resume(){},
    }})
  })
  let currentArrange=[...arrange], currentWrite=[...write]
  async function readBatch() {
    await page.locator('.study-word-bank button').first().waitFor()
    const tiles=await page.locator('.study-word-bank button').allTextContents()
    const round=tiles.find(value=>/^\d+\.$/.test(value.trim()))?.trim()
    if(round) {
      currentArrange=arrange.map(sentence=>sentence.slice(0,-1)+' in round '+round)
      currentWrite=write.map(sentence=>sentence.slice(0,-1)+' in round '+round)
    }
  }
  const openingRequests:string[]=[]
  page.on('request',req=>{if(req.method()==='POST'&&/learning-path\/lessons(?:\/\d+\/open)?$/.test(req.url())) openingRequests.push(req.url())})
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  const nativeDialogs: string[] = []; page.on('dialog', dialog => {nativeDialogs.push(dialog.type()); void dialog.dismiss()})
  const word = await (await request.post(`${backend}/languages/${cid}/words`, {data:{term:'play',part_of_speech:'verb',level:'A1',meanings:[{language_id:native,value:'oynamak'}]}})).json()
  await page.setViewportSize({width:1440,height:700})
  await page.goto('/languages/en-tr/study/vocabulary?mode=learn&q=play')
  await page.locator('.study-picker-fiche').filter({has:page.getByText('play',{exact:true})}).last().getByRole('button').click()
  await expect(page.getByRole('button',{name:en.studyFlow.begin,exact:true})).toBeVisible()
  expect(openingRequests).toHaveLength(1)
  const examples=page.locator('.lesson-example-grid .context-example')
  await expect(examples).toHaveCount(6)
  await expect(examples.first().locator('blockquote')).toHaveText('I played the piano at home.')
  await expect(examples.first().locator('mark')).toHaveCount(0)
  await expect(examples.nth(2).locator('mark')).toHaveText('play')
  await expect(examples.first().locator('.lesson-example-top button')).toHaveCount(2)
  const rings=page.locator('.lesson-step-fill')
  await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset','100')
  await expect(page.locator('.lesson-step-marker').first()).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
  await page.evaluate(()=>{
    const bottom=document.querySelector('.lesson-introduction')!.getBoundingClientRect().bottom+scrollY
    window.scrollTo(0,scrollY+(bottom-innerHeight-scrollY)/2)
  })
  await expect.poll(async()=>Number(await rings.nth(0).getAttribute('stroke-dashoffset'))).toBeGreaterThan(35)
  await expect.poll(async()=>Number(await rings.nth(0).getAttribute('stroke-dashoffset'))).toBeLessThan(65)
  await page.locator('.study-progress').screenshot({path:'../output/playwright/word-progress-half-read.png'})
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight))
  await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset','0')
  await expect(page.locator('.lesson-step-check').first()).toHaveCount(0)
  await page.evaluate(()=>window.scrollTo(0,0))
  await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset','0')
  const pronunciation=page.locator('.lesson-pronunciation')
  await pronunciation.getByRole('button',{name:`${en.words.speak}: play`,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as {lessonSpeech:{rate:number}[]}).lessonSpeech.at(-1)!.rate)).toBeCloseTo(.55)
  await pronunciation.getByRole('button',{name:`${en.words.speakSlow}: play`,exact:true}).click()
  expect(await page.evaluate(()=>(window as unknown as {lessonSpeech:{rate:number}[]}).lessonSpeech.at(-1)!.rate)).toBeCloseTo(.55*.5)
  await expect(pronunciation.locator('[aria-pressed=true]')).toHaveCount(1)
  await pronunciation.getByRole('button',{name:`${en.words.speakSlow}: play`,exact:true}).click()
  await expect(pronunciation.locator('[aria-pressed=true]')).toHaveCount(0)
  await page.getByRole('button', {name:en.studyFlow.begin,exact:true}).click()
  await expect(page.locator('.lesson-step').nth(0).locator('.lesson-step-check')).toHaveCount(1)
  for (let i=0;i<arrange.length;i++) {
    for (const token of currentArrange[i].split(' ')) await page.locator('.study-word-bank button').filter({hasText: new RegExp('^'+token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')}).click()
    await page.getByRole('button',{name:en.lessonNotebook.check,exact:true}).click()
    await expect(page.locator('.study-progress')).toContainText(`${i+1}/5`)
    await expect(rings.nth(1)).toHaveAttribute('stroke-dashoffset',String(100-(i+1)*20))
    await expect(page.locator('.study-result-words')).toHaveAttribute('aria-label',currentArrange[i])
    await expect(page.locator('.study-word-bank')).toHaveCount(0)
    if(i===0) {
      await page.reload()
      await expect(page.getByRole('button',{name:en.studyFlow.begin,exact:true})).toBeVisible()
      await expect(page.locator('.study-progress .lesson-step')).toHaveCount(4)
      await expect(page.locator('.study-result-words')).toHaveCount(0)
      await expect(page.locator('.study-progress')).toContainText('0/5')
      await page.locator('.lesson-header h1').click()
      await page.screenshot({path:'../output/playwright/word-study-introduction-desktop.png',fullPage:true})
      await page.setViewportSize({width:320,height:780})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
      await page.evaluate(()=>window.scrollTo(0,0))
      await page.screenshot({path:'../output/playwright/word-study-introduction-mobile.png'})
      await page.setViewportSize({width:1440,height:1000})
      await page.getByRole('button',{name:en.studyFlow.begin,exact:true}).click()
      await readBatch()
      for (const token of currentArrange[0].split(' ')) await page.locator('.study-word-bank button').filter({hasText:new RegExp('^'+token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')}).click()
      await expect(page.locator('.lesson-draft-note')).toHaveCount(0)
      await page.getByRole('button',{name:en.lessonNotebook.check,exact:true}).click()
      await expect(page.locator('.study-progress')).toContainText('1/5')
      const restart = page.getByRole('button',{name:en.reliability.restart,exact:true})
      await restart.click()
      const dialog = page.getByRole('dialog',{name:en.reliability.restart,exact:true})
      await expect(dialog).toBeVisible()
      await expect(dialog).toContainText(en.reliability.restartConfirm)
      await dialog.getByRole('button',{name:en.common.no,exact:true}).click()
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('.study-progress')).toContainText('1/5')
      await restart.click()
      await expect(dialog).toBeVisible()
      await page.screenshot({path:'../output/playwright/lesson-restart-confirm.png',fullPage:true})
      await dialog.getByRole('button',{name:en.common.yes,exact:true}).click()
      await expect(rings.nth(0)).toHaveAttribute('stroke-dashoffset','100')
      await page.getByRole('button',{name:en.studyFlow.begin,exact:true}).click()
      await expect(page.locator('.study-progress')).toContainText('0/5')
      await readBatch()
      for (const token of currentArrange[0].split(' ')) await page.locator('.study-word-bank button').filter({hasText:new RegExp('^'+token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')}).click()
      await page.getByRole('button',{name:en.lessonNotebook.check,exact:true}).click()
      await expect(page.locator('.study-progress')).toContainText('1/5')
    }
    await page.getByRole('button',{name:i===4 ? en.studyFlow.nextStage : en.studyFlow.continue,exact:true}).click()
  }
  const lastAnswerIds: string[] = []
  await page.route('**/learning-path/lessons/*/actions', async route => {
    const body = route.request().postDataJSON()
    if (body.action !== 'answer' || body.answer !== currentWrite.at(-1)) return route.continue()
    lastAnswerIds.push(body.request_id)
    if (lastAnswerIds.length > 1) return route.continue()
    const saved = await route.fetch()
    expect(saved.ok()).toBeTruthy()
    return route.abort('connectionreset')
  })
  for (const sentence of currentWrite) {
    await page.locator('textarea.study-writing-input').fill(sentence)
    const check = page.getByRole('button',{name:en.lessonNotebook.check,exact:true})
    if (sentence === currentWrite.at(-1)) {
      await check.click()
      await page.getByRole('button',{name:en.insights.retry,exact:true}).click()
      expect(lastAnswerIds).toHaveLength(2)
      expect(lastAnswerIds[0]).toBe(lastAnswerIds[1])
    } else {
      const response = page.waitForResponse(r => r.url().endsWith('/actions') && r.request().method()==='POST')
      await check.click()
      expect((await response).ok()).toBeTruthy()
    }
    await expect(page.locator('.study-result-sentence')).toHaveText(sentence)
    await expect(rings.nth(2)).toHaveAttribute('stroke-dashoffset',String(100-(currentWrite.indexOf(sentence)+1)*20))
    if (sentence===currentWrite.at(-1)) {
      const savedWord = await (await request.get(`${backend}/languages/${cid}/words/${word.id}`)).json()
      expect(savedWord.learning_status).toBe('reviewing')
      await page.setViewportSize({width:320,height:500})
    }
    await page.getByRole('button',{name:sentence===currentWrite.at(-1) ? en.studyFlow.finishStage : en.studyFlow.continue,exact:true}).click()
  }
  await expect(page.getByRole('heading',{name:en.studyFlow.completed,exact:true})).toBeVisible()
  await expect(page.locator('.study-progress [aria-current=step] .lesson-step-copy')).toHaveText(en.lessonNotebook.completedStep)
  await expect(page.getByText(en.lessonNotebook.finishedPractice,{exact:true})).toBeVisible()
  await expect(rings.nth(3)).toHaveAttribute('stroke-dashoffset','100')
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight))
  await expect(rings.nth(3)).toHaveAttribute('stroke-dashoffset','0')
  await expect(page.locator('.lesson-step').nth(3).locator('.lesson-step-check')).toHaveCount(1)
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(rings.nth(3)).toHaveCSS('transition-property','none')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.setViewportSize({width:1440,height:1000})
  await page.screenshot({path:'../output/playwright/word-study-completed.png',fullPage:true})
  await page.getByRole('button',{name:en.lessonNotebook.returnWords,exact:true}).click()
  await page.getByRole('searchbox',{name:en.words.searchPlaceholder}).fill('play')
  await expect(page.getByText(en.words.noResults,{exact:true})).toBeVisible()
  const todayFilter = page.getByRole('button',{name:en.studySelection.learnedToday})
  await todayFilter.click()
  await expect(todayFilter).toHaveAttribute('aria-pressed','true')
  const history = page.locator('.study-picker-grid')
  await expect(history.getByText('play',{exact:true})).toBeVisible()
  await expect(history.getByText('oynamak',{exact:true})).toBeVisible()
  const days = await (await request.get(`${backend}/languages/${cid}/stats/daily`)).json()
  expect(days.at(-1).learned).toBeGreaterThan(0)
  await todayFilter.click()
  await expect(todayFilter).toHaveAttribute('aria-pressed','false')
  await page.goto(`/languages/en-tr/study/vocabulary?word=${word.id}&mode=review`)
  await expect(page.getByRole('button',{name:en.studyFlow.begin,exact:true})).toBeVisible()
  await expect(page.locator('.study-progress')).toContainText('0/5')
  await expect(page.locator('.study-result')).toHaveCount(0)
  expect(errors).toEqual([])
  expect(nativeDialogs).toEqual([])
})
test('word examples highlight noun plurals without marking unrelated words', async ({page}) => {
  let term='goat', part='noun', sentences=['The goat is eating grass.','We saw many goats.','Goats produce milk.','A goatskin bag and scapegoats.','She feeds the goats.','My grandfather has a pet goat.']
  await page.route('**/learning-path/lessons',route=>route.fulfill({json:{id:9001,word_id:9001,topic_id:null,stage:0,revision:0,next_review:null,review_stage:0,progress:[0,0],feedback:null,
    content:{kind:'word',term,meaning:'Örnek anlam',level:'A1',part_of_speech:part,
      teaching:{overview:'Kullanım açıklaması.',patterns:[],usage_note:'',common_mistake:''},
      examples:sentences.map(sentence=>({sentence,translation:'Örnek çeviri.',collocation:term}))}}}))
  const open=async()=>{await page.goto(`/languages/en-tr/study/vocabulary?word=9001&mode=learn`);await expect(page.locator('.context-example')).toHaveCount(6)}
  await open()
  await expect(page.locator('.lesson-focus-word')).toHaveText(['goat','goats','Goats','goats','goat'])
  await expect(page.locator('.context-example blockquote')).toHaveText(sentences)
  await page.screenshot({path:'../output/playwright/noun-plural-highlights.png',fullPage:true})
  for(const example of [
    {term:'child',text:'Children meet a child, not childish words.',expected:['Children','child']},
    {term:'mouse',text:'Mice and a mouse beside a mousepad.',expected:['Mice','mouse']},
    {term:'city',text:'Cities and a city.',expected:['Cities','city']},
    {term:'box',text:'Boxes and a box beside a boxer.',expected:['Boxes','box']},
    {term:'sheep',text:'Sheep beside a sheepdog.',expected:['Sheep']},
  ]) {
    term=example.term;sentences=Array(6).fill(example.text)
    await open()
    await expect(page.locator('.lesson-focus-word')).toHaveText(Array.from({length:6},()=>example.expected).flat())
    await expect(page.locator('.context-example blockquote')).toHaveText(sentences)
  }
  term='play';part='verb';sentences=Array(6).fill('We play; they played yesterday.')
  await open()
  await expect(page.locator('.lesson-focus-word')).toHaveText(Array(6).fill('play'))
  term='goat cheese';part='noun';sentences=Array(6).fill('Goat cheese and goats cheese.')
  await open()
  await expect(page.locator('.lesson-focus-word')).toHaveText(Array(6).fill('Goat cheese'))
})

test('lesson retries a quota failure with a temporary model and gives one correction', async ({page, request}) => {
  const word = await (await request.post(`${backend}/languages/${cid}/words`, {
    data:{term:'play',meanings:[{language_id:native,value:'oynamak'}]},
  })).json()
  const selected = (await (await request.get(`${backend}/settings/ai`)).json()).text.models[0]
  const attempts: {request_id:string; text_model?:string; token_indexes:number[]}[] = []
  await page.route('**/learning-path/lessons/*/actions', route => {
    const body = route.request().postDataJSON()
    if (body.action !== 'answer') return route.continue()
    attempts.push(body)
    return attempts.length === 1
      ? route.fulfill({status:503,json:{detail:{code:'quota_exceeded'}}})
      : route.continue()
  })
  await page.setViewportSize({width:390,height:820})
  await page.goto(`/languages/en-tr/study/vocabulary?word=${word.id}&mode=learn`)
  await page.getByRole('button',{name:en.studyFlow.begin,exact:true}).click()
  const bank = page.locator('.study-word-bank button')
  const chosen = page.locator('.study-tile-selected')
  for (const token of arrange[0].split(' ').reverse()) await bank.filter({hasText:new RegExp('^'+token.replace('.', '\\.')+'$')}).click()
  await page.getByRole('button',{name:en.lessonNotebook.check,exact:true}).click()
  await page.getByRole('button',{name:en.lessonNotebook.chooseOtherModel,exact:true}).click()
  const dialog = page.getByRole('dialog',{name:en.lessonNotebook.chooseOtherModel,exact:true})
  const option = dialog.getByRole('button',{name:/^gemini-/}).first()
  const model = await option.textContent()
  expect(model).not.toBe(selected)
  await option.click()
  await expect(page.getByRole('button',{name:en.lessonNotebook.tryAgain,exact:true})).toBeVisible()
  await expect(page.locator('.study-result-reference')).toHaveCount(0)
  await expect(chosen).toHaveCount(arrange[0].split(' ').length)
  expect(attempts[1]).toEqual({...attempts[0],text_model:model})
  while (await chosen.count()) await chosen.first().click()
  for (const token of arrange[0].split(' ')) await bank.filter({hasText:new RegExp('^'+token.replace('.', '\\.')+'$')}).click()
  await page.getByRole('button',{name:en.lessonNotebook.tryAgain,exact:true}).click()
  await expect(page.locator('.study-result-words')).toHaveAttribute('aria-label',arrange[0])
  expect(attempts[2].text_model).toBeUndefined()
  expect((await (await request.get(`${backend}/settings/ai`)).json()).text.models[0]).toBe(selected)
})

test('a legacy word can get its missing meaning in the study screen', async ({page, request}) => {
  const library = `${backend}/languages/${cid}/words`
  const imported = await request.post(library + '/import', {data:{rows:[{term:'play'}]}})
  expect(imported.ok()).toBeTruthy()
  const words = await (await request.get(library)).json()
  const old = words.findLast((word: {term:string; meanings:unknown[]}) => word.term === 'play' && !word.meanings.length)
  expect(old).toBeTruthy()
  await page.goto(`/languages/en-tr/study/vocabulary?word=${old.id}&mode=learn`)
  await page.getByRole('button',{name:en.lessonNotebook.addMeaning,exact:true}).click()
  const dialog = page.getByRole('dialog',{name:en.lessonNotebook.addMeaning,exact:true})
  await dialog.getByRole('textbox').fill('oynamak')
  await dialog.getByRole('button',{name:en.common.save,exact:true}).click()
  await expect(page.getByRole('button',{name:en.studyFlow.begin,exact:true})).toBeEnabled()
  await expect(page).toHaveURL(new RegExp(`word=${old.id}`))
  const repaired = await (await request.get(library + '/' + old.id)).json()
  expect(repaired.meanings).toEqual([{language_id:native,value:'oynamak'}])
})

test('dirty topic draft survives canceling close and is discarded explicitly', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.goto('/languages/en-tr/topics')
  await page.getByRole('button',{name:en.topics.add,exact:false}).first().click()
  const form = page.getByRole('dialog').locator('form.entry-form')
  await form.locator('input').first().fill('Unsaved draft')
  await page.keyboard.press('Escape')
  await expect(page.getByText(en.reliability.unsaved, {exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.common.no,exact:true}).click()
  await expect(form.locator('input').first()).toHaveValue('Unsaved draft')
  await page.getByRole('dialog').getByRole('button',{name:en.common.close,exact:true}).click()
  await page.getByRole('button',{name:en.common.yes,exact:true}).click()
  await expect(form).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('today scrolls again after discarding a quick-add draft', async ({page}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({width,height:720})
    await page.goto('/languages/en-tr/today')
    const add = page.locator('.desk-quick button').first()
    const pageOverflow = () => page.evaluate(() => document.body.style.overflow)
    const initialOverflow = await pageOverflow()
    await add.click()
    const form = page.locator('.quick-add-panel')
    const word = form.locator('[data-quick-add-first]')
    await word.fill('Discarded draft')
    await page.keyboard.press('Escape')
    await page.getByRole('button',{name:en.library.wordKeepEditing,exact:true}).click()
    await expect(word).toHaveValue('Discarded draft')
    expect(await pageOverflow()).toBe('hidden')

    await form.getByRole('button',{name:en.common.close,exact:true}).click()
    await page.getByRole('button',{name:en.library.wordDiscard,exact:true}).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(add).toBeFocused()
    await expect.poll(pageOverflow).toBe(initialOverflow)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(720)
    const start = await page.evaluate(() => scrollY)
    await page.mouse.move(30,250)
    await page.mouse.wheel(0,300)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(start)
  }
})

test('inline label colors open on a semicircle and persist in both forms', async ({page}, testInfo) => {
  // Repeated runs share one database, so the label name must stay unique.
  const labelName = `Inline color tag ${Date.now()}`
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const item of [
    {path:'words',width:1440,name:'Word color sample',color:'blue',hex:'#3b82f6'},
    {path:'topics',width:320,name:'Topic color sample',color:'purple',hex:'#8b5cf6'},
  ] as const) {
    await page.setViewportSize({width:item.width,height:820})
    await page.goto(`/languages/en-tr/${item.path}`)
    await page.locator('.notebook-heading .notebook-add-button').click()
    const form = page.locator('form.entry-form')
    await form.locator('input').first().fill(item.name)
    await form.locator('.quick-add-more > summary').click()
    const textBox = form.locator('textarea:visible').first()
    const height = await textBox.evaluate(element => element.clientHeight)
    await expect(textBox).toHaveCSS('resize','none')
    await expect(textBox).toHaveCSS('overflow-y','auto')
    await textBox.fill('A line of text\n'.repeat(35))
    const overflow = await textBox.evaluate(element => {
      element.scrollTop = element.scrollHeight
      return {height:element.clientHeight, scrollTop:element.scrollTop}
    })
    expect(overflow.height).toBe(height)
    expect(overflow.scrollTop).toBeGreaterThan(0)
    await textBox.clear()
    await form.locator('.entry-label-options > button:last-child').click()
    const editor = form.locator('.entry-label-create')
    const name = editor.getByRole('textbox',{name:en.labels.namePlaceholder,exact:true})
    const trigger = editor.locator('.entry-label-color-trigger')
    const palette = editor.getByRole('group',{name:en.labels.color,exact:true})
    await name.fill(labelName)
    const animate = item.path === 'words'
    await page.emulateMedia({reducedMotion:animate ? 'no-preference' : 'reduce'})
    // Start with the trigger against the top edge, where the arc has no room above it.
    await trigger.evaluate(element => {
      const body = element.closest('.entry-dialog-body')!
      body.scrollTop += element.getBoundingClientRect().top - body.getBoundingClientRect().top - 2
    })
    await trigger.click()
    await expect(palette.getByRole('button')).toHaveCount(9)
    const triggerBox = (await trigger.boundingBox())!
    const nameBox = (await name.boundingBox())!
    const paletteBox = (await palette.boundingBox())!
    const origin = {x:triggerBox.x + triggerBox.width / 2,y:triggerBox.y + triggerBox.height / 2}
    expect(nameBox.x + nameBox.width - triggerBox.x - triggerBox.width).toBeCloseTo(5,0)
    expect(Math.abs(nameBox.y + nameBox.height / 2 - origin.y)).toBeLessThanOrEqual(1)
    await expect(trigger.locator('span')).toHaveCSS('visibility','hidden')
    await expect(editor.locator('.entry-label-color-popover')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
    await expect(palette.getByRole('button').first().locator('span')).toHaveCSS('width','18px')
    if (animate) {
      const starts = await palette.evaluate(group => {
        const buttons = [...group.querySelectorAll('button')]
        const animations = buttons.flatMap(button => button.getAnimations())
        for (const animation of animations) {
          animation.pause()
          animation.currentTime = 0
        }
        const positions = buttons.map(button => {
          const box = button.getBoundingClientRect()
          return {x:box.x + box.width / 2,y:box.y + box.height / 2}
        })
        animations.forEach(animation => animation.finish())
        return {count:animations.length,positions}
      })
      expect(starts.count).toBe(9)
      for (const start of starts.positions) {
        expect(start.x).toBeCloseTo(origin.x,0)
        expect(start.y).toBeCloseTo(origin.y,0)
      }
    } else {
      await expect(palette.getByRole('button').first()).toHaveCSS('animation-name','none')
    }
    const centers = await palette.getByRole('button').evaluateAll(buttons => buttons.map(button => {
      const box = button.getBoundingClientRect()
      return {x:box.x + box.width / 2,y:box.y + box.height / 2}
    }))
    const first = centers[0]
    const last = centers[centers.length - 1]
    const radius = (last.x - first.x) / 2
    expect(last.y).toBeCloseTo(first.y,0)
    expect(first.y).toBeCloseTo(origin.y,0)
    expect(centers[4].y).toBeLessThan(first.y - 75)
    for (const center of centers) {
      expect(Math.hypot(center.x - first.x - radius,center.y - first.y)).toBeCloseTo(radius,0)
    }
    const bounds = await page.locator('.entry-dialog-body').evaluate(body => {
      const {left,top} = body.getBoundingClientRect()
      return {left,top,right:left + body.clientWidth}
    })
    expect(paletteBox.y).toBeGreaterThanOrEqual(bounds.top)
    expect(paletteBox.x).toBeGreaterThanOrEqual(bounds.left)
    expect(paletteBox.x + paletteBox.width).toBeLessThanOrEqual(bounds.right)
    await page.screenshot({path:testInfo.outputPath(`label-color-arc-${item.path}.png`)})
    await expect(palette.getByRole('button',{name:en.labels.colors.red,exact:true})).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(palette.getByRole('button',{name:en.labels.colors.orange,exact:true})).toBeFocused()
    const popup = editor.locator('.entry-label-color-popover')
    if (animate) {
      await popup.evaluate(element => {
        element.getAnimations({subtree:true}).forEach(animation => { animation.playbackRate = 0.1 })
      })
    }
    await page.keyboard.press('Escape')
    if (animate) {
      await expect(popup).toHaveAttribute('inert','')
      await expect(trigger.locator('span')).toHaveCSS('visibility','hidden')
      const closing = await popup.evaluate(element => {
        const animations = element.getAnimations({subtree:true})
        const rates = animations.map(animation => animation.playbackRate)
        for (const animation of animations) {
          animation.pause()
          animation.currentTime = 0
        }
        const centers = [...element.querySelectorAll('button')].map(button => {
          const box = button.getBoundingClientRect()
          return {x:box.x + box.width / 2,y:box.y + box.height / 2}
        })
        animations.forEach(animation => animation.finish())
        return {rates,centers}
      })
      expect(closing.rates).toHaveLength(9)
      expect(closing.rates.every(rate => rate < 0)).toBe(true)
      for (const center of closing.centers) {
        expect(center.x).toBeCloseTo(origin.x,0)
        expect(center.y).toBeCloseTo(origin.y,0)
      }
    }
    await expect(popup).toHaveCount(0)
    await expect(trigger.locator('span')).toHaveCSS('visibility','visible')
    await expect(trigger).toBeFocused()
    await trigger.click()
    await name.click()
    await expect(popup).toHaveCount(0)
    await expect(name).toBeFocused()
    await trigger.click()
    await palette.getByRole('button',{name:en.labels.colors[item.color],exact:true}).press('Enter')
    await expect(popup).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await expect(trigger).toHaveAttribute('aria-label',`${en.labels.color}: ${en.labels.colors[item.color]}`)
    const labelResponse = page.waitForResponse(response => response.url().includes('/labels?scope=') && response.request().method() === 'POST')
    await editor.getByRole('button',{name:en.labels.add,exact:true}).click()
    expect((await (await labelResponse).json()).color).toBe(item.hex)
    await expect(form.getByRole('button',{name:labelName,exact:true})).toHaveAttribute('aria-pressed','true')
    if (item.path === 'words') await form.locator('input[required]').nth(1).fill('Sample meaning')
    else await form.locator('textarea[required]').fill('Sample description')
    const entryResponse = page.waitForResponse(response => response.url().endsWith(`/languages/${cid}/${item.path}`) && response.request().method() === 'POST')
    await page.getByRole('dialog').getByRole('button',{name:en.common.add,exact:true}).click()
    const entry = await (await entryResponse).json()
    expect(entry.labels).toEqual(expect.arrayContaining([expect.objectContaining({name:labelName,color:item.hex})]))
    await expect(form).toHaveCount(0)
  }
})

test('settings starts with the study assistant without data or backup controls', async ({page}) => {
  await page.goto('/settings')
  await expect(page.locator('.studio-settings > header:first-child').getByRole('heading',{name:en.studio.aiTitle,exact:true})).toBeVisible()
  await expect(page.locator('.studio-settings input[type=checkbox],.studio-settings input[type=file],.studio-settings a[download]')).toHaveCount(0)
  await expect(page.getByRole('navigation',{name:en.studio.aiTitle,exact:true})).toBeVisible()
  await page.screenshot({path:'../output/playwright/settings-simplified.png',fullPage:true})
})

test('settings models open below the trigger and remain a draft until saved', async ({page}) => {
  const modelOrder = ['gemini-3.5-flash-lite','gemini-3.6-flash','gemini-3.8-flash','gemini-4-hydrogen']
  for (const width of [1440, 390]) {
    await page.setViewportSize({width,height:850})
    await page.goto('/settings')
    const trigger = page.getByRole('button',{name:new RegExp(en.studio.chooseModel)})
    const menu = page.getByRole('group',{name:en.studio.chooseModel,exact:true})
    const save = page.getByRole('button',{name:en.common.save,exact:true})
    const current = await trigger.locator('code').textContent()
    await trigger.click()
    await expect(trigger).toHaveAttribute('aria-expanded','true')
    await expect(menu.locator('button small')).toHaveText(modelOrder)
    await expect(menu.getByRole('button',{pressed:true})).toContainText(current!)
    const triggerBox = (await trigger.boundingBox())!
    const menuBox = (await menu.boundingBox())!
    const [first, second] = await Promise.all([menu.getByRole('button').nth(0).boundingBox(),menu.getByRole('button').nth(1).boundingBox()])
    expect(menuBox.x).toBeCloseTo(triggerBox.x,0)
    expect(menuBox.width).toBeCloseTo(triggerBox.width,0)
    expect(menuBox.y).toBeGreaterThan(triggerBox.y + triggerBox.height)
    expect(second!.y).toBeGreaterThan(first!.y + first!.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.keyboard.press('Tab')
    await expect(menu.getByRole('button').first()).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
    await trigger.click()
    await page.locator('.ai-chain-card > h2').click()
    await expect(menu).toBeHidden()
    await trigger.click()
    await menu.getByRole('button',{pressed:true}).click()
    await expect(save).toBeDisabled()
    await trigger.click()
    const alternative = menu.getByRole('button',{pressed:false}).first()
    const model = await alternative.locator('small').textContent()
    await alternative.click()
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
    await expect(trigger.locator('code')).toHaveText(model!)
    await expect(save).toBeEnabled()
    await trigger.click()
    await expect(menu.locator('button small')).toHaveText(modelOrder)
    await expect(menu.getByRole('button',{pressed:true})).toContainText(model!)
    await page.keyboard.press('Escape')
    await page.getByRole('button',{name:en.common.cancel,exact:true}).click()
    await expect(trigger.locator('code')).toHaveText(current!)
    await expect(save).toBeDisabled()
  }
})

test('model settings use the shared success and error notices', async ({page}) => {
  let saves = 0
  await page.route('**/settings/ai', route => {
    if (route.request().method() !== 'PATCH') return route.continue()
    if (++saves === 1) return route.fulfill({status:503,json:{detail:{code:'provider_unavailable'}}})
    return route.fulfill({json:route.request().postDataJSON()})
  })
  await page.goto('/settings')
  await page.getByRole('button',{name:new RegExp(en.studio.chooseModel)}).click()
  await page.locator('.ai-model-options button[aria-pressed=false]').first().click()
  const save = page.getByRole('button',{name:en.common.save,exact:true})
  await save.click()
  await expect(page.locator('.operation-notification-card.is-error').getByRole('alert')).toBeVisible()
  await expect(save).toBeEnabled()
  await save.click()
  await expect(page.locator('.operation-notification-card.is-success').getByRole('status')).toHaveText(en.studio.settingsSaved)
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
test('a short reading stays in setup without generating questions', async ({page}) => {
  const generated: string[] = []
  page.on('request', request => {if (request.method() === 'POST' && /reading\/(questions|history)$/.test(request.url())) generated.push(request.url())})
  await page.setViewportSize({width:320,height:800})
  await page.goto('/languages/en-tr/study/reading')
  const choice = page.getByRole('group',{name:en.reading.chooseEntry})
  const generatedTab = choice.getByRole('button',{name:en.reading.generate,exact:true})
  const ownTab = choice.getByRole('button',{name:en.reading.own,exact:true})
  await expect(generatedTab).toHaveAttribute('aria-pressed','true')
  await page.getByRole('button',{name:en.reading.topicCustom,exact:true}).click()
  const topic = page.getByRole('textbox',{name:en.reading.topic,exact:true})
  await page.keyboard.press('Tab')
  await expect(topic).toBeFocused()
  await expect(topic).toHaveCSS('border-top-color','rgb(86, 120, 140)')
  await expect(topic).toHaveCSS('outline-style','none')
  await expect(page.locator('.reading-topic-heading > span')).toHaveText(en.reading.topic)
  await ownTab.focus()
  await page.keyboard.press('Enter')
  await expect(ownTab).toHaveAttribute('aria-pressed','true')
  const tab = (await ownTab.boundingBox())!
  const form = (await page.locator('#reading-setup').boundingBox())!
  expect(Math.abs(tab.y + tab.height - form.y)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await choice.screenshot({path:'../output/playwright/reading-source-tabs-mobile.png',animations:'disabled'})
  const title = page.getByRole('textbox',{name:en.reading.ownTitleLabel,exact:true})
  const text = page.getByRole('textbox',{name:en.reading.paste,exact:true})
  await title.focus()
  await expect(title.locator('..')).toHaveCSS('border-top-color','rgb(86, 120, 140)')
  await text.focus()
  await expect(text.locator('..')).toHaveCSS('border-top-color','rgb(86, 120, 140)')
  await text.fill('A short private text.')
  await page.getByRole('button',{name:en.reading.start,exact:false}).click()
  await expect(page.locator('.reading-passage')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveText(en.reading.tooShort)
  await expect(page.getByRole('button',{name:en.reading.showQuestions,exact:true})).toHaveCount(0)
  await expect(text).toHaveValue('A short private text.')
  expect(generated).toEqual([])
})

test('reading back during question preparation keeps the form without a warning', async ({page}) => {
  const passage = 'A quiet morning by the lake near our village. The quiet water reflects the trees. During our visit we watched birds fly along the water and heard wind moving softly through the tall trees.'
  let releaseQuestions!: () => void
  const heldQuestions = new Promise<void>(resolve => {releaseQuestions = resolve})
  await page.route('**/reading/questions', async route => {
    await heldQuestions
    await route.continue()
  })
  await page.goto('/languages/en-tr/study/reading')
  await page.getByRole('button',{name:en.reading.own,exact:true}).click()
  const title = page.getByRole('textbox',{name:en.reading.ownTitleLabel,exact:true})
  const text = page.getByRole('textbox',{name:en.reading.paste,exact:true})
  await title.fill('Morning by the lake')
  await text.fill(passage)
  const request = page.waitForRequest('**/reading/questions')
  await page.getByRole('button',{name:en.reading.start,exact:false}).click()
  const questions = await request
  try {
    await expect(page.getByRole('status')).toHaveText(en.reading.preparingQuestions)
    await page.getByRole('button',{name:en.common.back,exact:true}).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(title).toHaveValue('Morning by the lake')
  } finally {
    releaseQuestions()
  }
  const response = await questions.response()
  expect(response?.ok()).toBeTruthy()
  await response?.finished()
  await expect(text).toHaveValue(passage)
  await expect(page.locator('.reading-passage')).toHaveCount(0)
})

test('reading history saves an exact passage and supports search, reopening and deletion', async ({page, request}, testInfo) => {
  const base = '/languages/en-tr/study/reading'
  const title = 'Morning by the lake'
  const firstLine = 'A quiet morning by the lake near our village.'
  const passage = `${firstLine}\n\n  The quiet water reflects the trees. During our visit we watched birds fly along the water and heard wind moving softly through the tall trees.  `
  const search = page.getByRole('searchbox',{name:en.reading.history.search})
  const newReading = page.getByRole('link',{name:en.reading.history.newReading,exact:true})
  await page.setViewportSize({width:1440,height:920})
  await page.goto(base)
  await page.getByRole('group',{name:en.reading.chooseEntry}).screenshot({path:'../output/playwright/reading-source-tabs-desktop.png',animations:'disabled'})
  await page.getByRole('link',{name:en.reading.history.title,exact:true}).click()
  await expect(page.getByRole('heading',{name:en.reading.history.empty,exact:true})).toBeVisible()
  await expect(search).toHaveCount(0)
  await testInfo.attach('reading-history-empty',{body:await page.screenshot(),contentType:'image/png'})
  await expect(newReading).toHaveCount(0)
  await page.getByRole('link',{name:en.common.back,exact:true}).click()
  await page.getByRole('button',{name:en.reading.own,exact:false}).click()
  await page.getByRole('textbox',{name:en.reading.ownTitleLabel,exact:true}).fill(title)
  await expect(page.getByRole('button',{name:en.reading.start,exact:false})).toBeDisabled()
  await page.locator('textarea').first().fill(passage)
  let questionRequests = 0
  page.on('request', req => {if (req.method() === 'POST' && req.url().endsWith('/reading/questions')) questionRequests++})
  let releaseQuestions!: () => void
  const heldQuestions = new Promise<void>(resolve => {releaseQuestions = resolve})
  let releaseArchive!: () => void
  const heldArchive = new Promise<void>(resolve => {releaseArchive = resolve})
  await page.route('**/reading/questions', async route => {
    await heldQuestions
    await route.continue()
  }, {times:1})
  await page.route('**/reading/history', async route => {
    await heldArchive
    await route.fulfill({status:503,json:{detail:{code:'provider_unavailable'}}})
  }, {times:1})
  await page.getByRole('button',{name:en.reading.start,exact:false}).click()
  try {
    try {
      await expect(page.getByRole('status')).toHaveText(en.reading.preparingQuestions)
      await expect(page.locator('.reading-passage')).toHaveCount(0)
    } finally {
      releaseQuestions()
    }
    await expect(page.getByRole('status')).toHaveText(en.reading.savingHistory)
    await expect(page.locator('.reading-passage')).toHaveCount(0)
  } finally {
    releaseArchive()
  }
  await expect(page.getByRole('alert')).toContainText(en.reading.history.saveError)
  await expect(page.locator('.reading-passage')).toHaveCount(0)
  const saving = page.waitForResponse(response => response.url().endsWith('/reading/history') && response.request().method() === 'POST' && response.ok())
  await page.getByRole('button',{name:en.insights.retry,exact:true}).click()
  await saving
  expect(questionRequests).toBe(1)
  await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible()
  await expect(page.getByRole('heading',{name:en.reading.questions,exact:true})).toBeHidden()
  await page.getByRole('button',{name:en.common.back,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('textbox',{name:en.reading.ownTitleLabel,exact:true})).toHaveValue(title)
  await page.getByRole('link',{name:en.reading.history.title,exact:true}).click()
  const open = page.getByRole('link',{name:title,exact:true})
  await open.click()
  const passageCard = page.locator('article.reading-paper')
  const questionCard = page.locator('article.reading-paper + .study-disclosure')
  const questionPanel = page.locator('#reading-question-panel')
  const showQuestions = questionCard.getByRole('button',{name:en.reading.showQuestions,exact:true})
  await expect(page.locator('.study-disclosure')).toHaveCount(1)
  await expect(passageCard.locator('.reading-passage')).toBeVisible()
  await expect(passageCard.getByRole('button',{name:en.reading.showQuestions,exact:true})).toHaveCount(0)
  await expect(showQuestions).toHaveAttribute('aria-expanded','false')
  await expect(questionPanel).toHaveAttribute('inert','')
  await expect(questionPanel).toHaveCSS('transition-duration','0.24s, 0.2s, 0s')
  await showQuestions.click()
  await expect(questionPanel.locator('.reading-questions')).toHaveCSS('border-top-width','0px')
  const questions = page.locator('.reading-question')
  const first = questions.first()
  await first.getByRole('radio').nth(1).check()
  await first.getByRole('button',{name:en.reading.checkQuestion,exact:true}).click()
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  await expect(questions.nth(1).getByRole('radio').first()).toBeEnabled()
  await expect(page.locator('.reading-score')).toHaveCount(0)
  await first.getByRole('button',{name:en.reading.locateEvidence,exact:true}).click()
  await expect(page.locator('.reading-passage mark')).toHaveText(firstLine)
  await page.getByRole('button',{name:en.reading.backToQuestion,exact:true}).click()
  await expect(first.locator('.reading-question-feedback')).toBeFocused()
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(questionPanel).toHaveCSS('transition-property','none')
  await questionCard.getByRole('button',{name:en.reading.hideQuestions,exact:true}).click()
  await expect(first).toBeHidden()
  await expect(passageCard.locator('.reading-passage')).toBeVisible()
  await showQuestions.click()
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.getByRole('link',{name:en.common.back,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/history$/)
  await expect(open).toBeVisible()
  const row = page.getByRole('listitem').filter({has:open})
  const searchLine = await search.evaluate(input=>getComputedStyle(input).borderBottomColor)
  await search.focus()
  await expect(search).toBeFocused()
  await expect(search).toHaveCSS('outline-style','none')
  await expect(search).toHaveCSS('box-shadow','none')
  await expect(search).toHaveCSS('border-bottom-color',searchLine)
  const rowBackground = await row.evaluate(element=>getComputedStyle(element).backgroundColor)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox',{name:new RegExp(en.listening.sort)})).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(open).toBeFocused()
  await expect(row).not.toHaveCSS('background-color',rowBackground)
  await search.focus()
  await open.hover()
  await expect(row).not.toHaveCSS('background-color',rowBackground)
  await testInfo.attach('reading-history-desktop',{body:await page.screenshot(),contentType:'image/png'})

  await search.fill('unmatched')
  await expect(page.getByRole('heading',{name:en.reading.history.noMatches,exact:true})).toBeVisible()
  await search.clear()
  await expect(search).toBeFocused()
  await expect(open).toBeVisible()
  await search.fill('LAKE')
  await open.click()
  await expect(page.locator('.reading-passage')).toBeVisible()
  expect(await page.locator('.reading-passage').textContent()).toBe(passage)
  await page.getByRole('button',{name:en.reading.showQuestions,exact:true}).click()
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  await page.reload()
  await expect(page.locator('.reading-passage')).toBeVisible()
  expect(await page.locator('.reading-passage').textContent()).toBe(passage)
  await page.getByRole('button',{name:en.reading.showQuestions,exact:true}).click()
  await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
  for (const [index, option] of [[1,1],[2,0],[3,1]]) {
    const question = questions.nth(index)
    await question.getByRole('radio').nth(option).check()
    await question.getByRole('button',{name:en.reading.checkQuestion,exact:true}).click()
    await expect(question.getByRole('status')).toContainText(en.reading.verdictCorrect)
  }
  await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')
  await expect(page.locator('.reading-score li')).toHaveCount(4)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({path:'../output/playwright/reading-graded-desktop.png',fullPage:true,animations:'disabled'})
  await page.getByRole('link',{name:en.common.back,exact:true}).click()
  await expect(search).toHaveValue('LAKE')
  await expect(row).not.toContainText('3 / 4')

  await page.setViewportSize({width:390,height:840})
  await expect(open).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy()
  await testInfo.attach('reading-history-mobile',{body:await page.screenshot(),contentType:'image/png'})
  await page.getByRole('button',{name:new RegExp(en.common.delete,'i')}).click()
  await expect(page.getByRole('heading',{name:en.reading.history.deleteTitle,exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.common.no,exact:true}).click()
  await expect(open).toBeVisible()
  await page.getByRole('button',{name:new RegExp(en.common.delete,'i')}).click()
  await page.getByRole('button',{name:en.common.yes,exact:true}).click()
  await expect(open).toHaveCount(0)
  const history = await (await request.get(`${backend}/languages/${cid}/reading/history`)).json()
  expect(history.items).toEqual([])
  await search.clear()
  await expect(search).toHaveCount(0)
  await expect(newReading).toHaveCount(0)
})

test('reading groups collected words and topics and shows both in the top notice', async ({page}) => {
  const url = `${backend}/languages/${cid}/reading`
  const choices = [
    {word: 'gave up', term: 'give up', kind: 'phrase', meaning: 'Stop trying'},
    {word: 'trying to repair', term: 'Try to + verb', kind: 'topic', meaning: 'Express an attempt'},
  ]
  const responses = choices.map(choice => ({...choice, reliable:true, level:'A2', existing_id:null,
    description:'A short explanation of this verb pattern.', explanation:'This describes an attempt in the passage.',
    example:'She gave up trying to repair the old bicycle.', translation:'Bisikleti tamir etmeye çalışmaktan vazgeçti.', token:choice.kind}))
  await page.route(`${url}/explain`, route => {
    const payload = route.request().postDataJSON()
    expect(payload.kind).toBeUndefined()
    return route.fulfill({json:responses.find(item => item.word === payload.selection)})
  })
  await page.route(`${url}/prepare`, route => route.fulfill({json:responses.find(item=>item.token === route.request().postDataJSON().token)}))
  await page.route(`${url}/save`, route => {
    expect(route.request().postDataJSON().tokens).toEqual(['phrase', 'topic'])
    return route.fulfill({json:{added:{words:1,topics:1}}})
  })
  await page.setViewportSize({width:390,height:840})
  await page.goto('/languages/en-tr/study/reading')
  await page.getByRole('button',{name:new RegExp(en.reading.options.tiny)}).click()
  await page.getByRole('button',{name:new RegExp(en.reading.start)}).click()
  const passage = page.locator('.reading-passage')
  await expect(page.locator('.reading-paper-level')).toHaveText('A2')
  for (const choice of choices) {
    await passage.evaluate((node, word) => {
      const text = node.querySelector('p')!.firstChild!
      const start = text.textContent!.indexOf(word)
      const range = document.createRange()
      range.setStart(text,start); range.setEnd(text,start+word.length)
      window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range)
    },choice.word)
    await page.getByRole('button',{name:en.reading.explain,exact:true}).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText(choice.meaning,{exact:true})).toBeVisible()
    await expect(dialog.getByRole('group',{name:en.reading.classification})).toHaveCount(0)
    if (choice.kind === 'phrase') {
      await expect(dialog.locator('.modal-footer').getByRole('button',{name:en.reading.collectForReading,exact:true})).toBeVisible()
      await dialog.screenshot({path:'../output/playwright/reading-explain-mobile.png',animations:'disabled'})
    }
    await dialog.getByRole('button',{name:en.reading.collectForReading,exact:true}).click()
    await expect(dialog).toHaveCount(0)
  }
  await page.getByRole('button',{name:`${en.reading.reviewRecords} 2`,exact:true}).click()
  const collection = page.getByRole('dialog',{name:en.reading.pendingRecords})
  await expect(collection.getByRole('heading',{name:`${en.reading.destinations.word} 1`})).toBeVisible()
  await expect(collection.getByRole('heading',{name:`${en.reading.destinations.topic} 1`})).toBeVisible()
  const entries = collection.locator('.reading-record-groups li')
  await expect(entries).toHaveCount(2)
  for (const entry of await entries.all()) {
    await expect(entry).toHaveCSS('border-bottom-width','0px')
  }
  await expect(collection.getByRole('button',{name:en.common.edit})).toHaveCount(0)
  await page.screenshot({path:'../output/playwright/reading-collection-mobile.png',animations:'disabled'})
  await collection.getByRole('button',{name:en.reading.saveNotebook,exact:true}).click()
  const toast = page.locator('.operation-notification-card')
  await expect(toast).toHaveCount(1)
  await expect(toast.getByText(en.reading.wordsAdded_one.replace('{{count}}','1'),{exact:true})).toBeVisible()
  await expect(toast.getByText(en.reading.topicsAdded_one.replace('{{count}}','1'),{exact:true})).toBeVisible()
  const geometry = await toast.evaluate(card => {
    const box = card.getBoundingClientRect()
    const stack = card.parentElement!.getBoundingClientRect()
    return {offset:Math.abs(box.x + box.width / 2 - stack.x - stack.width / 2), top:box.y}
  })
  expect(geometry.offset).toBeLessThanOrEqual(1)
  expect(geometry.top).toBeLessThan(50)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.screenshot({path:'../output/playwright/reading-notification-mobile.png',animations:'disabled'})
})

test('reading history groups dates and changes order with the sort control', async ({page}, testInfo) => {
  const entry = {level:'A2', word_count:206, question_count:0, correct_count:null}
  const items = [
    {...entry,run_id:'a',title:'A Day in the City',finished_at:'2026-11-23T16:00:00Z'},
    {...entry,run_id:'b',title:'A Wonderful Saturday at the Park',finished_at:'2026-11-23T15:00:00Z'},
    {...entry,run_id:'c',title:'An Afternoon at the Library',finished_at:'2026-11-21T15:00:00Z'},
  ]
  await page.route('**/reading/history?*', route => {
    const sort = new URL(route.request().url()).searchParams.get('sort')
    return route.fulfill({json:{page:1,total_pages:1,items:sort === 'oldest' ? [...items].reverse() : items}})
  })
  await page.setViewportSize({width:1440,height:920})
  await page.goto('/languages/en-tr/study/reading/history')
  const groups = page.locator('.study-history-day')
  const sort = page.getByRole('combobox',{name:new RegExp(en.listening.sort)})
  await expect(groups).toHaveCount(2)
  await expect(groups.first().getByRole('listitem')).toHaveCount(2)
  await expect(groups.last().getByRole('listitem')).toHaveCount(1)
  await sort.click()
  await page.getByRole('option',{name:en.listening.oldest,exact:true}).click()
  await expect(page).toHaveURL(/\?sort=oldest$/)
  await expect(groups.first().getByRole('heading',{level:3})).toHaveText('An Afternoon at the Library')
  await testInfo.attach('reading-history-date-groups',{body:await page.screenshot(),contentType:'image/png'})
  await page.setViewportSize({width:390,height:840})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy()
  const day = (await groups.first().getByRole('heading',{level:2}).boundingBox())!
  const title = (await groups.first().getByRole('heading',{level:3}).first().boundingBox())!
  expect(day.y + day.height).toBeLessThan(title.y)
})

test('study pages share the same Back position and history search layout', async ({page}) => {
  test.setTimeout(120000)
  const base = '/languages/en-tr/study'
  const historyModes = ['reading','listening','writing','chat','speaking','shadowing','pronunciation']
  const studyAccents: Record<string, string> = {
    vocabulary:'rgb(47, 90, 67)', topics:'rgb(47, 90, 67)',
    reading:'rgb(58, 91, 110)', listening:'rgb(58, 91, 110)',
    writing:'rgb(122, 90, 56)', chat:'rgb(122, 90, 56)', speaking:'rgb(122, 90, 56)',
    shadowing:'rgb(154, 79, 59)', pronunciation:'rgb(154, 79, 59)',
  }
  await page.route('**/reading/history?*', route => route.fulfill({json:{page:1,total_pages:1,items:[
    {run_id:'position',title:'Sample reading',finished_at:'2026-11-23T16:00:00Z',level:'A2',word_count:80,question_count:0,correct_count:null},
  ]}}))
  await page.route('**/practice/history-page?*', route => route.fulfill({json:{page:1,page_size:5,total:1,items:[
    {id:42,title:'Sample practice',updated_at:'2026-11-23T16:00:00Z',status:'completed',level:'A2'},
  ]}}))

  const back = page.getByRole('link',{name:en.common.back,exact:true})
  for (const width of [1920,390,320]) {
    await page.setViewportSize({width,height:900})
    await page.goto(`${base}/vocabulary`)
    await expect(back).toBeVisible()
    const expected = (await back.boundingBox())!
    for (const mode of ['vocabulary','topics',...historyModes]) {
      const modeUrl = `${base}/${mode}`
      await page.goto(modeUrl)
      await expect(back).toHaveAttribute('href',base)
      await expect(page.locator('.study-page-heading h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth),mode).toBeLessThanOrEqual(width)
      const modeBack = (await back.boundingBox())!
      const content = (await page.locator('.study-preparation').boundingBox())!
      const gutter = width === 1920 ? width * .073 : Math.max(16, Math.min(width * .05, 20))
      const main = (await page.locator('#main-content').boundingBox())!
      expect(main.width,mode).toBeGreaterThanOrEqual(width - 16)
      expect(content.x,mode).toBeCloseTo(main.x + gutter,0)
      expect(content.x + content.width,mode).toBeCloseTo(main.x + main.width - gutter,0)
      expect(Math.abs(modeBack.x - expected.x),mode).toBeLessThanOrEqual(1)
      expect(Math.abs(modeBack.y - expected.y),mode).toBeLessThanOrEqual(1)
      if (width === 1920) {
        await expect(page.locator('.desk-content')).toHaveCSS('accent-color', studyAccents[mode])
        await expect(page.locator('.study-page-icon')).toHaveCSS('color', studyAccents[mode])
        if (historyModes.includes(mode)) await expect(page.locator('.study-preparation footer .btn-primary')).toHaveCSS('background-color', studyAccents[mode])
        if (mode === 'reading') await expect(page.locator('.reading-lengths .is-active')).toHaveCSS('border-top-color', 'rgb(86, 120, 140)')
      }
      if (mode === 'topics') {
        const row = page.locator('.study-search-row')
        const search = (await row.getByRole('searchbox').boundingBox())!
        const filter = (await row.getByRole('combobox').boundingBox())!
        const activity = (await row.locator('.study-activity-filters').boundingBox())!
        const bounds = (await row.boundingBox())!
        if (width === 1920) {
          expect(Math.abs(filter.x - search.x - search.width - 24)).toBeLessThanOrEqual(1)
          expect(Math.abs(activity.x + activity.width - bounds.x - bounds.width)).toBeLessThanOrEqual(1)
        } else {
          expect(Math.abs(search.width - bounds.width)).toBeLessThanOrEqual(1)
          expect(filter.y).toBeGreaterThan(search.y + search.height)
          expect(activity.y).toBeGreaterThan(filter.y + filter.height)
        }
      }
      if (!historyModes.includes(mode)) continue
      if (mode === 'reading' && width !== 320) await page.screenshot({path:`../output/playwright/reading-preparation-${width === 1920 ? 'desktop' : 'mobile'}.png`,fullPage:width === 1920,animations:'disabled'})

      const historyUrl = `${modeUrl}/history`
      await page.locator(`a[href="${historyUrl}"]`).click()
      await expect(back).toHaveAttribute('href',modeUrl)
      const historyBack = (await back.boundingBox())!
      const history = (await page.locator('.reading-history-page').boundingBox())!
      const historyMain = (await page.locator('#main-content').boundingBox())!
      expect(history.x + history.width,mode).toBeCloseTo(historyMain.x + historyMain.width - gutter,0)
      expect(Math.abs(historyBack.x - expected.x),mode).toBeLessThanOrEqual(1)
      expect(Math.abs(historyBack.y - expected.y),mode).toBeLessThanOrEqual(1)

      const row = page.locator('.study-history-search-row')
      const search = row.getByRole('searchbox')
      await expect(search).toBeVisible()
      if (width === 1920) await expect(page.locator('.study-history-day h2 time').first()).toHaveCSS('color', studyAccents[mode])
      expect(await page.evaluate(() => document.documentElement.scrollWidth),mode).toBeLessThanOrEqual(width)
      const searchBox = (await search.boundingBox())!
      const rowBox = (await row.boundingBox())!
      const options = row.locator('.study-search-options')
      const optionBox = (await options.boundingBox())!
      expect(Math.abs(optionBox.x + optionBox.width - rowBox.x - rowBox.width)).toBeLessThanOrEqual(1)
      if (width === 1920) {
        expect(Math.abs(optionBox.x - searchBox.x - searchBox.width - 24)).toBeLessThanOrEqual(1)
      } else {
        expect(optionBox.y).toBeGreaterThan(searchBox.y + searchBox.height)
      }
      if (mode === 'reading' && width !== 320) await page.screenshot({path:`../output/playwright/study-history-${width === 1920 ? 'desktop' : 'mobile'}.png`,fullPage:width === 1920,animations:'disabled'})
      await back.click()
      await expect(page).toHaveURL(modeUrl)
      await back.click()
      await expect(page).toHaveURL(base)
    }
  }
})

test('notebook organizer only supports deleting and ordering', async ({page}) => {
  await page.goto('/languages')
  await page.getByRole('button', {name:en.notebookLibrary.manage, exact:true}).click()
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
  const form = page.getByRole('dialog').locator('form.entry-form')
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
  await page.emulateMedia({reducedMotion:'reduce'})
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
  const suggest = form.getByRole('button',{name:en.library.wordSuggestion,exact:true})
  const before = (await suggest.boundingBox())!
  await suggest.click()
  await pending
  const during = (await suggest.boundingBox())!
  expect(during.width).toBe(before.width)
  expect(during.height).toBe(before.height)
  await form.locator('input').nth(1).fill('My edited meaning')
  const response = page.waitForResponse('**/words/suggest/details')
  release(); await response
  await expect(suggest).toBeEnabled()
  await expect(form.locator('input').nth(1)).toHaveValue('My edited meaning')
})

test('word study extends search to the right-aligned filters and shares the add form', async ({page, request}) => {
  const create = await request.post(`${backend}/languages/${cid}/words`, {data:{
    term:'picker filter sample', part_of_speech:'noun', level:'B2',
    meanings:[{language_id:native, value:'örnek'}],
  }})
  expect(create.ok()).toBeTruthy()
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/languages/en-tr/study/vocabulary?mode=learn&q=picker+filter+sample')
  const search = page.getByRole('searchbox',{name:en.words.searchPlaceholder})
  const level = page.getByRole('combobox',{name:en.words.fields.level})
  const part = page.getByRole('combobox',{name:en.words.fields.part_of_speech})
  const grid = page.locator('.study-picker-grid')
  await expect(grid.locator('.study-picker-fiche')).toHaveCount(1)
  const searchBox = (await search.boundingBox())!
  const levelBox = (await level.boundingBox())!
  const partBox = (await part.boundingBox())!
  const gridBox = (await grid.boundingBox())!
  expect(Math.abs(searchBox.x - gridBox.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(levelBox.x - searchBox.x - searchBox.width - 24)).toBeLessThanOrEqual(1)
  expect(partBox.x + partBox.width).toBeLessThan(gridBox.x + gridBox.width)
  await level.focus()
  await level.press('ArrowDown')
  await expect(page.getByRole('listbox',{name:en.words.fields.level})).toBeVisible()
  await level.press('ArrowDown')
  await level.press('Enter')
  await expect(level).toContainText('A1')
  await expect(page.getByText(en.words.noResults,{exact:true})).toBeVisible()
  await level.click()
  await page.getByRole('option',{name:'B2',exact:true}).click()
  await part.click()
  await page.getByRole('option',{name:en.words.partsOfSpeech.noun,exact:true}).click()
  await expect(grid.locator('.study-picker-fiche')).toHaveCount(1)

  await page.getByRole('button',{name:en.todayAgenda.repeat,exact:true}).click()
  await expect(level).toContainText('B2')
  await expect(part).toContainText(en.words.partsOfSpeech.noun)
  await expect(page.getByRole('button',{name:en.studySelection.reviewedToday})).toBeVisible()
  await page.setViewportSize({width:390,height:844})
  expect((await level.boundingBox())!.y).toBeGreaterThan((await search.boundingBox())!.y)
  await part.click()
  await expect(page.getByRole('listbox',{name:en.words.fields.part_of_speech})).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await part.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)

  await page.getByRole('button',{name:en.words.add,exact:true}).click()
  const form = page.locator('form.entry-form')
  await expect(form.locator('textarea').first()).toBeHidden()
  await form.locator('.quick-add-more > summary').click()
  await expect(form.locator('summary').filter({hasText:en.library.wordRelations})).toBeVisible()
  await form.locator('input').first().fill('Unsaved word')
  await page.keyboard.press('Escape')
  const confirm = page.getByRole('dialog',{name:en.library.wordUnsavedTitle})
  await expect(confirm).toContainText(en.library.wordUnsavedMessage)
  await confirm.getByRole('button',{name:en.library.wordKeepEditing}).click()
  await expect(form.locator('input').first()).toHaveValue('Unsaved word')
  await page.keyboard.press('Escape')
  await confirm.getByRole('button',{name:en.library.wordDiscard}).click()
  await expect(form).toHaveCount(0)
})

test('topic pages navigate across boundaries without loading the full list', async ({page,request}) => {
  for (let i=0;i<12;i++) await request.post(`${backend}/languages/${cid}/topics`,{data:{title:`Paged ${String(i).padStart(2,'0')}`,description:'Pagination topic'}})
  const listRequests: string[] = []
  page.on('request',req => {if (req.url() === `${backend}/languages/${cid}/topics` && req.method() === 'GET') listRequests.push(req.url())})
  await page.goto('/languages/en-tr/topics')
  await page.getByRole('searchbox').fill('Paged')
  await expect(page.locator('.notebook-list > li')).toHaveCount(10)
  await expect(page.locator('.notebook-list > li').last()).toContainText('Paged 09')
  await page.locator('.notebook-list > li').last().getByRole('button',{name:en.library.actions,exact:false}).click()
  await page.locator('.notebook-list > li').last().getByRole('button',{name:en.detail.expand,exact:true}).click()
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
  await page.getByRole('button',{name:en.studio.start,exact:true}).click()
  const finish = page.getByRole('button',{name:en.studio.finish,exact:true})
  await finish.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('checkbox')).not.toBeChecked()
  const confirm = dialog.getByRole('button',{name:en.reading.history.finishAction,exact:true})
  await confirm.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await confirm.click()
  await expect(page).toHaveURL(/\/study$/)
  const after = await (await request.get(`${backend}/languages/${cid}/stats/daily`)).json()
  expect(after.at(-1).practiced).toBe(before.at(-1).practiced+1)
  expect(errors).toEqual([])
})


test('each independent practice has an opt-in history and reopens its original content', async ({page,request}) => {
  for (const mode of ['writing','chat','speaking','shadowing','pronunciation'] as const) {
    const base = `/languages/en-tr/study/${mode}`
    const title = en.practiceArchive.title.replace('{{mode}}',en.studio.modes[mode])
    const source = `A short reference for ${mode}.`
    await page.goto(base)
    await page.getByRole('link',{name:title,exact:true}).click()
    await expect(page.getByRole('heading',{name:en.practiceArchive.empty,exact:true})).toBeVisible()
    await expect(page.locator('.reading-history-welcome').getByRole('link')).toHaveCount(0)
    await page.getByRole('link',{name:en.common.back,exact:true}).click()
    await expect(page).toHaveURL(new RegExp(`${base}$`))
    if (mode === 'shadowing' || mode === 'pronunciation') {
      await page.getByRole('button',{name:en.reading.own,exact:false}).click()
      await page.locator('textarea').first().fill(source)
    } else {
      await expect(page.locator('.reading-entry, .reading-own-text')).toHaveCount(0)
      if (mode !== 'writing') {
        await page.getByRole('button',{name:en.reading.topicCustom,exact:true}).click()
        await page.getByRole('textbox',{name:en.reading.topic,exact:true}).fill(source)
      }
    }
    await page.getByRole('button',{name:en.studio.start,exact:true}).click()
    const editor = page.locator('textarea.studio-editor')
    const latest = 'My final draft with an unsaved change.'
    if (mode === 'writing') {
      await expect(editor).toHaveValue('')
      await editor.fill(latest)
    }
    const archivedTitle = mode === 'writing' ? 'My favorite free time activity' : source
    await page.getByRole('button',{name:mode === 'chat' ? en.chat.finish : mode === 'speaking' ? en.speaking.finish : en.studio.finish,exact:true}).click()
    const dialog = page.getByRole('dialog')
    const keep = dialog.getByRole('checkbox')
    await expect(keep).not.toBeChecked()
    await keep.check()
    await dialog.getByRole('button',{name:mode === 'chat' || mode === 'speaking' ? en.chat.skipReview : en.reading.history.finishAction,exact:true}).click()
    await expect(page).toHaveURL(`${page.url().split('/languages')[0]}${base}/history`)
    await expect(page.locator('.reading-history-header').getByRole('link')).toHaveCount(0)
    const row = page.getByRole('link',{name:archivedTitle,exact:true})
    await expect(row.locator('.study-history-meta time, .study-history-open')).toHaveCount(0)
    if (mode === 'writing' || mode === 'shadowing' || mode === 'pronunciation') {
      const wordCount = (mode === 'writing' ? latest : source).split(' ').length
      await expect(row.locator('.study-history-meta')).toContainText(en.reading.wordCount.replace('{{count}}',String(wordCount)))
      await expect(row.locator('.listening-history-excerpt')).toHaveCount(0)
      await expect(row.locator('.study-history-meta')).not.toContainText(en.listening.audioSaved)
    }
    await row.click()
    await expect(page.getByRole('heading',{name:archivedTitle,exact:true})).toBeVisible()
    await page.reload()
    await expect(page.getByRole('link',{name:en.common.back,exact:true})).toHaveAttribute('href',`${base}/history`)
    if (mode === 'writing') await expect(editor).toHaveValue(latest)
    const archiveId = page.url().split('/').at(-1)
    expect(Number(archiveId)).toBeGreaterThan(0)
    await request.delete(`${backend}/languages/${cid}/practice/${archiveId}`)
  }
})

test('preparation drafts warn on exit and keep text when leaving is cancelled', async ({page}) => {
  for (const mode of ['writing', 'chat', 'speaking', 'listening', 'reading', 'shadowing', 'pronunciation']) {
    await page.goto(`/languages/en-tr/study/${mode}`)
    const topicOnly = ['writing','chat','speaking'].includes(mode)
    const option = topicOnly ? en.reading.topicCustom : en.reading.own
    await page.getByRole('button', {name:option, exact:topicOnly}).click()
    const text = topicOnly ? page.getByRole('textbox',{name:en.reading.topic,exact:true}) : page.locator('textarea').first()
    await text.fill('Draft that must not disappear silently.')
    await page.locator('.desk-navigation').getByRole('link', {name:en.nav.stats, exact:true}).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', {name:mode === 'reading' ? en.reading.return : en.common.no, exact:true}).click()
    await expect(text).toHaveValue('Draft that must not disappear silently.')
    const unloadPrevented = await page.evaluate(() => {
      const event = new Event('beforeunload', {cancelable:true})
      window.dispatchEvent(event)
      return event.defaultPrevented
    })
    expect(unloadPrevented).toBeTruthy()
    await page.locator('.desk-navigation').getByRole('link', {name:en.nav.stats, exact:true}).click()
    await dialog.getByRole('button', {name:mode === 'reading' ? en.reading.discardExit : en.common.yes, exact:true}).click()
    await expect(page.locator('.insights')).toBeVisible()
  }
})

test('late practice creation stays on the chosen page and discards transient content', async ({page,request}) => {
  let release!: () => void
  let created!: () => void
  const held = new Promise<void>(resolve => {release=resolve})
  const ready = new Promise<void>(resolve => {created=resolve})
  let sessionId = 0
  await page.route(`**/languages/${cid}/practice`,async route => {
    if (route.request().method() !== 'POST') {await route.continue(); return}
    const response = await route.fetch()
    sessionId = (await response.json()).id
    created()
    await held
    await route.fulfill({response})
  })
  await page.goto('/languages/en-tr/study/writing')
  await page.getByRole('button',{name:en.studio.start,exact:true}).click()
  await ready
  await page.locator('.desk-navigation').getByRole('link',{name:en.nav.stats,exact:true}).click()
  await expect(page.locator('.insights')).toBeVisible()
  const discarded = page.waitForResponse(response => response.url().endsWith(`/${sessionId}/discard`))
  release()
  expect((await discarded).ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/stats$/)
  expect((await request.get(`${backend}/languages/${cid}/practice/${sessionId}`)).status()).toBe(404)
})

test('notebook identity stays distinct when language-code slugs collide', async ({page,request}) => {
  const ids: number[] = []
  for (const [target,native] of [['en-us','tr'],['en','us-tr']]) {
    const response = await request.post(backend+'/languages',{data:{target:{code:target,name:target},native:{code:native,name:native}}})
    expect(response.status()).toBe(201)
    ids.push((await response.json()).id)
  }
  for (const id of ids) {
    await page.goto(`/languages/notebook-${id}/today`)
    await expect(page.locator('.desk-navigation')).toBeVisible()
    await expect(page.locator('.desk-navigation a').first()).toHaveAttribute('href',`/languages/notebook-${id}/today`)
  }
  await page.goto('/languages/en-us-tr/today')
  await expect(page).toHaveURL(/\/languages$/)
  await page.goto('/languages/en-tr/today')
  await expect(page.locator('.desk-navigation a').first()).toHaveAttribute('href',`/languages/notebook-${cid}/today`)
})

test('word fields filter typed searches, support keyboard selection and clearing on desktop and mobile', async ({page}) => {
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:900})
    await page.goto('/languages/en-tr/words?add=1')
    await page.getByText(en.quickAdd.more, {exact:true}).click()
    const type = page.getByRole('combobox',{name:en.words.fields.part_of_speech,exact:true})
    await expect(type).toHaveValue('')
    await expect(type).not.toHaveAttribute('placeholder')
    await type.click()
    await expect(page.getByRole('option',{name:en.common.notSelected,exact:true})).toHaveAttribute('aria-selected','true')
    await type.fill('ver')
    await expect(page.getByRole('option')).toHaveCount(2)
    await expect(page.getByRole('option',{name:en.words.partsOfSpeech.verb,exact:true})).toBeVisible()
    await page.keyboard.press('Home')
    await page.keyboard.press('Enter')
    await expect(type).toHaveValue(en.words.partsOfSpeech.verb)
    await page.keyboard.press('Tab')
    const level = page.getByRole('combobox',{name:en.words.fields.level,exact:true})
    await level.fill('b')
    await expect(page.getByRole('option')).toHaveCount(2)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(level).toHaveValue('B2')
    await level.fill('no match')
    await expect(page.getByRole('option')).toHaveCount(0)
    await expect(page.locator('.entry-dialog').getByRole('status')).toContainText(en.usability.noMatches)
    await page.keyboard.press('Escape')
    await expect(level).toHaveValue('B2')
    await expect(page.getByRole('dialog')).toBeVisible()
    await type.fill('')
    await page.keyboard.press('Tab')
    await level.fill('')
    await page.keyboard.press('Tab')
    await expect(type).toHaveValue('')
    await expect(level).toHaveValue('')
    await level.click()
    await page.getByRole('option',{name:'A1',exact:true}).click()
    await level.click()
    await page.getByRole('option',{name:en.common.notSelected,exact:true}).click()
    await expect(level).toHaveValue('')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  }
})

test('topic lesson opening can be retried in place after a provider error', async ({page,request}) => {
  const topic = await (await request.post(`${backend}/languages/${cid}/topics`, {
    data:{title:'Retry topic opening',description:'Practise a grammatical pattern'},
  })).json()
  const endpoint = `${backend}/languages/${cid}/learning-path/lessons`
  const calls:unknown[] = []
  await page.route(endpoint, route => {
    calls.push(route.request().postDataJSON())
    return calls.length <= 2
      ? route.fulfill({status:503,json:{detail:{code:calls.length === 1 ? 'invalid_response' : 'provider_unavailable'}}})
      : route.continue()
  })
  await page.setViewportSize({width:390,height:820})
  await page.goto(`/languages/en-tr/study/topics?mode=learn&topic=${topic.id}`)
  const card = page.locator('.lesson-open-error')
  const retry = card.getByRole('button',{name:en.insights.retry,exact:true})
  async function expectRetryCentered() {
    await expect(retry).toBeVisible()
    const bounds = (await card.boundingBox())!
    const button = (await retry.boundingBox())!
    expect(Math.abs(button.x + button.width / 2 - bounds.x - bounds.width / 2)).toBeLessThanOrEqual(1)
    await expect(card.getByRole('button',{name:en.lessonNotebook.chooseOtherModel,exact:true})).toHaveCount(0)
  }
  await expectRetryCentered()
  await page.setViewportSize({width:1440,height:900})
  await retry.click()
  await expectRetryCentered()
  await retry.click()
  await expect(page.getByRole('heading',{name:topic.title,exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:en.studyFlow.begin,exact:true})).toBeEnabled()
  await expect(page).toHaveURL(new RegExp(`mode=learn&topic=${topic.id}$`))
  expect(calls).toEqual(Array.from({length:3},()=>({topic_id:topic.id,new_attempt:true})))
})

test('topic picker adds in place, filters by level, and starts fresh after reload', async ({page}) => {
  await page.goto('/languages/en-tr/study/topics?mode=learn')
  await page.locator('.study-word-actions').getByRole('button',{name:en.topics.add,exact:true}).click()
  const form = page.getByRole('dialog').locator('form.entry-form')
  await form.locator('input').first().fill('Topic practice parity')
  await page.getByRole('dialog').getByRole('button',{name:en.common.add,exact:true}).click()
  await expect(form.locator('textarea')).toBeFocused()
  await form.locator('textarea').fill('Practice using a topic in sentences')
  await page.getByRole('dialog').getByRole('button',{name:en.common.add,exact:true}).click()
  await expect(form).toHaveCount(0)
  await expect(page).toHaveURL(/study\/topics\?/)
  const entry = page.locator('.study-picker-fiche').filter({hasText:'Topic practice parity'})
  await expect(entry).toBeVisible()
  await page.locator('.study-search-options').getByRole('combobox').click()
  await page.getByRole('option',{name:'A2',exact:true}).click()
  await expect(entry).toHaveCount(0)
  await page.locator('.study-search-options').getByRole('combobox').click()
  await page.getByRole('option',{name:en.studySelection.allLevels,exact:true}).click()
  await entry.getByRole('button').click()
  await page.getByRole('button',{name:en.studyFlow.begin,exact:true}).click()
  const bank = page.locator('.study-word-bank button')
  await expect(bank.first()).toBeVisible()
  const original = (await bank.allTextContents()).sort()
  await bank.first().click()
  const prepared = page.waitForResponse(response =>
    response.url().endsWith('/actions') && response.request().postDataJSON().action === 'prepare')
  await page.reload()
  expect((await prepared).ok()).toBeTruthy()
  await expect(page.locator('.study-progress')).toContainText('0/5')
  await page.getByRole('button',{name:en.studyFlow.begin,exact:true}).click()
  await expect(bank.first()).toBeVisible()
  expect((await bank.allTextContents()).sort()).not.toEqual(original)
  await expect(page.locator('.study-tile-selected')).toHaveCount(0)

  await page.route('**/stats/activity?**', route => route.fulfill({json:{
    learned_topics:[{id:81,title:'Learned topic',description:'Description'}],
    reviewed_topics:[{id:82,title:'Reviewed topic',description:'Description'}],
    learned_topic_times:{81:'2026-11-25T10:00:00Z'},
    reviewed_topic_times:{82:'2026-11-25T11:00:00Z'},
  }}))
  for (const [mode, label, title] of [
    ['learn',en.studySelection.learnedToday,'Learned topic'],
    ['review',en.studySelection.reviewedToday,'Reviewed topic'],
  ]) {
    await page.goto(`/languages/en-tr/study/topics?mode=${mode}`)
    const chip = page.getByRole('button',{name:label,exact:true})
    await chip.click()
    await expect(page.locator('.study-picker-grid').getByText(title,{exact:true})).toBeVisible()
    await expect(chip).toHaveAttribute('aria-pressed','true')
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed','false')
    await page.locator('.study-word-actions').getByRole('button',{name:en.topics.add,exact:true}).click()
    await expect(form).toBeVisible()
  }
})

test('switching interface language never reopens a completed topic lesson', async ({page,request}) => {
  const topic = await (await request.post(`${backend}/languages/${cid}/topics`,{data:{title:'Locale regression',description:'Past tense'}})).json()
  let lesson = await (await request.post(`${backend}/languages/${cid}/learning-path/lessons`,{data:{topic_id:topic.id}})).json()
  const url = `${backend}/languages/${cid}/learning-path/lessons/${lesson.id}`
  async function action(action: string, answer = '', token_indexes?: number[]) {
    const response = await request.post(url+'/actions',{data:{revision:lesson.revision,request_id:crypto.randomUUID(),action,answer,token_indexes}})
    expect(response.ok()).toBeTruthy()
    lesson = await response.json()
  }
  await action('next')
  for (const sentence of arrange) {
    const used = new Set<number>()
    const indexes = sentence.split(' ').map(token => {
      const index = lesson.exercise.tokens.findIndex((value:string,i:number) => value===token && !used.has(i))
      used.add(index); return index
    })
    await action('answer','',indexes); await action('next')
  }
  for (let i=0;i<write.length;i++) {
    await action('answer',write[i])
    if (i<write.length-1) await action('next')
  }
  // Start from the final answer already present in the open session.
  await page.route('**/learning-path/lessons/*/open', route => route.fulfill({json:lesson}), {times:1})
  await page.goto(`/languages/en-tr/study/topics?lesson=${lesson.id}&mode=learn`)
  await page.getByRole('button',{name:en.studyFlow.finishStage,exact:true}).click()
  await expect(page.getByRole('heading',{name:en.studyFlow.completed,exact:true})).toBeVisible()
  const before = await (await request.get(url)).json()
  expect(before.stage).toBe(3)
  const opens: string[] = []
  page.on('request',req => {if(req.url()===url+'/open') opens.push(req.url())})
  await page.locator('.ui-language-trigger').click()
  await page.getByRole('button',{name:'Türkçe',exact:true}).click()
  await expect(page.locator('html')).toHaveAttribute('lang','tr')
  const after = await (await request.get(url)).json()
  expect(after.stage).toBe(3)
  expect(after.revision).toBe(before.revision)
  expect(opens).toEqual([])
})

test('a simple cross-origin browser POST cannot delete a notebook', async ({page,request}) => {
  await page.goto('http://localhost:5178/')
  await page.evaluate(async ({backend,cid}) => {
    await fetch(`${backend}/languages/${cid}/deletion`, {method:'POST',mode:'no-cors'})
  }, {backend,cid})
  expect((await request.get(`${backend}/languages/${cid}`)).status()).toBe(200)
})


test('review cards present a start action without a scheduled date', async ({page}) => {
  const reviewDate = '2024-11-22'
  const word = {id:81, title:'Review word', detail:'Example meaning', level:'A2', next_review:reviewDate}
  const topic = {id:91, title:'Review topic', detail:'Example explanation', level:'B1', next_review:reviewDate}
  await page.route('**/learning-path/agenda?**', route => {
    const params = new URL(route.request().url()).searchParams
    const group = params.get('group')
    const item = group === 'word_review' ? word : group === 'topic_review' ? topic : null
    const size = Number(params.get('page_size'))
    const items = item ? [item, {...item,id:item.id+1,title:item.title+' 2'}].slice(0,size) : []
    return route.fulfill({json:{items,total:item ? 2 : 0,page:1,page_size:size}})
  })
  await page.goto('/languages/en-tr/today')
  for (const [group,item] of [['word',word],['topic',topic]] as const) {
    const section = page.locator('.today-agenda-section').filter({has:page.locator(`#today-${group}_review`)})
    const action = {name:`${en.todayAgenda.repeat}: ${item.title}`,exact:true}
    const card = section.locator('.today-entry-card')
    await expect(card.getByRole('link',action)).toBeVisible()
    await expect(card.getByRole('button')).toHaveCount(0)
    await expect(section.getByRole('link',{name:en.todayAgenda.showAll})).toHaveAttribute('href',new RegExp(`/study/${group === 'word' ? 'vocabulary' : 'topics'}\\?mode=review$`))
    await expect(card.locator('time')).toHaveCount(0)
  }

  await page.route('**/words/page?**', route => route.fulfill({json:{items:[{...word,term:word.title,primary_meaning:word.detail,part_of_speech:'noun',next_review_date:reviewDate}],total:1,page:1,total_pages:1}}))
  await page.route('**/topics/page?**', route => route.fulfill({json:{items:[{...topic,description:topic.detail,next_review_date:reviewDate}],total:1,page:1,total_pages:1}}))
  for (const [mode,item] of [['vocabulary',word],['topics',topic]] as const) {
    await page.goto(`/languages/en-tr/study/${mode}?mode=review`)
    const card = page.locator('.study-picker-fiche')
    await expect(card.getByRole('button',{name:`${en.todayAgenda.repeat}: ${item.title}`,exact:true})).toBeVisible()
    await expect(card.getByRole('button')).toHaveCount(1)
    await expect(card.locator('time')).toHaveCount(0)
  }
})

test('today exposes capture actions before compact empty agenda on mobile', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.route('**/learning-path/agenda?**', route => route.fulfill({json:{items:[],total:0,page:1,page_size:5}}))
  await page.goto(`/languages/notebook-${cid}/today`)
  const quick = page.locator('.desk-quick')
  await expect(quick).toBeVisible()
  expect((await quick.boundingBox())!.y).toBeLessThan(600)
  await expect(page.locator('.today-agenda-section.is-empty')).toHaveCount(4)
  expect((await page.locator('.today-agenda-empty').first().boundingBox())!.height).toBeLessThan(80)
  await page.screenshot({path:'../output/playwright/today-compact-mobile.png',fullPage:true})
})

test('today opens matching study lists and shares a safe quick-add panel on desktop and mobile', async ({page,request}) => {
  const created = await request.post(`${backend}/languages`,{
    data:{target:{code:'pt',name:'Portuguese'},native:{code:'tr',name:'Turkish'}},
  })
  expect(created.status()).toBe(201)
  const course = await created.json()
  const api = `${backend}/languages/${course.id}`
  const url = `/languages/notebook-${course.id}`
  for (const term of ['queued word one','queued word two','new word']) {
    const response = await request.post(`${api}/words`, {
      data:{term,meanings:[{language_id:course.native_language.id,value:'Anlam'}]},
    })
    expect(response.status()).toBe(201)
    if (term.startsWith('queued')) {
      const word = await response.json()
      expect((await request.patch(`${api}/words/${word.id}/status`,{data:{status:'learning'}})).ok()).toBeTruthy()
    }
  }
  for (const [title,status] of [['queued topic','learning'],['new topic','new']]) {
    expect((await request.post(`${api}/topics`,{data:{title,status,description:'Konu açıklaması'}})).status()).toBe(201)
  }
  await page.setViewportSize({width:1440,height:900})
  await page.goto(url + '/today')
  const count = (group: string) => page.locator(`[aria-labelledby="today-${group}"] .today-agenda-count`)
  for (const [group, route, total] of [['word_learning','vocabulary',2],['topic_learning','topics',1],['word_review','vocabulary',0],['topic_review','topics',0]] as const) {
    await expect(count(group)).toHaveText(String(total))
    await page.locator(`[aria-labelledby="today-${group}"]`).getByRole('link',{name:en.todayAgenda.showAll}).click()
    const learn = group.endsWith('learning')
    await expect(page).toHaveURL(url + `/study/${route}?mode=${learn ? 'learn&filter=due' : 'review'}`)
    await expect(page.locator('.study-picker-fiche')).toHaveCount(total)
    if (learn) {
      const pending = page.getByRole('button',{name:en.quickAdd.pending.replace('{{count}}',String(total))})
      await expect(pending).toBeVisible()
      await page.reload()
      await expect(pending).toHaveAttribute('aria-pressed','true')
      await pending.click()
      await expect(page.locator('.study-picker-fiche')).toHaveCount(total + 1)
    }
    await page.getByRole('link',{name:en.quickAdd.backToday,exact:true}).click()
    await expect(page).toHaveURL(url + '/today')
  }
  const frontCard = page.locator('[aria-labelledby="today-word_learning"] .today-entry-card')
  await expect(frontCard.locator('.today-entry-action')).toHaveAttribute('href', /mode=learn&word=\d+$/)
  await frontCard.click({position:{x:30,y:30}})
  await expect(page).toHaveURL(/\/study\/vocabulary\?mode=learn&word=\d+$/)
  await page.getByRole('link',{name:en.quickAdd.backToday,exact:true}).click()
  await expect(page).toHaveURL(url + '/today')
  const wordButton = page.locator('.desk-quick button').first()
  await expect(wordButton).toHaveCSS('border-top-width','0px')
  await wordButton.click()
  const dialog = page.getByRole('dialog')
  const first = dialog.locator('[data-quick-add-first]')
  const meaning = dialog.locator('form input[required]').nth(1)
  await expect(first).toBeFocused()
  await expect(dialog.locator('.quick-add-more')).not.toHaveAttribute('open','')
  await first.fill('quick capture word')
  await meaning.fill('Hızlı ekleme')
  await dialog.locator('.quick-add-more > summary').click()
  await dialog.getByRole('checkbox',{name:en.words.fields.startLearning}).check()
  await meaning.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(wordButton).toBeFocused()
  await expect(page).toHaveURL(url + '/today')
  await expect(count('word_learning')).toHaveText('3')
  const toast = page.locator('.operation-notification-card').filter({hasText:'quick capture word'})
  await toast.getByRole('button',{name:en.languages.undo}).click()
  await expect(count('word_learning')).toHaveText('2')

  await page.setViewportSize({width:390,height:844})
  await page.locator('.desk-quick button').nth(1).click()
  await expect(first).toBeFocused()
  await expect.poll(async () => {
    const box = (await dialog.boundingBox())!
    return box.y + box.height
  }).toBeCloseTo(844,0)
  const bounds = (await dialog.boundingBox())!
  expect(bounds.y).toBeGreaterThan(0)
  const close = dialog.getByRole('button',{name:en.common.close,exact:true})
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('button',{name:en.quickAdd.again,exact:true})).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await first.fill('quick topic one')
  await dialog.locator('textarea[required]').fill('İlk açıklama')
  await dialog.getByRole('button',{name:en.quickAdd.again,exact:true}).click()
  await expect(first).toBeFocused()
  await expect(first).toHaveValue('')
  await expect(dialog.locator('textarea[required]')).toHaveValue('')
  await first.fill('quick topic two')
  await dialog.locator('textarea[required]').fill('İkinci açıklama')
  await dialog.getByRole('button',{name:en.common.add,exact:true}).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(url + '/today')
  const topics = await (await request.get(api + '/topics')).json()
  expect(topics.map((topic: {title:string}) => topic.title)).toEqual(expect.arrayContaining(['quick topic one','quick topic two']))
  const any = topics.find((topic: {title:string}) => topic.title === 'quick topic two')
  expect((await request.delete(`${api}/topics/${any.id}?expected_uid=stale`)).status()).toBe(409)
  expect((await request.get(`${api}/topics/${any.id}`)).ok()).toBeTruthy()
})

test('notebook overview pages and agenda links share the responsive layout', async ({page, request}) => {
  const created = await request.post(`${backend}/languages`, {
    data:{target:{code:'nl',name:'Dutch'},native:{code:'tr',name:'Turkish'}},
  })
  expect(created.status()).toBe(201)
  const course = await created.json()
  const store = `${backend}/languages/${course.id}`
  const path = `/languages/notebook-${course.id}`
  const label = await (await request.post(`${store}/labels?scope=topic`, {data:{name:'b'}})).json()
  for (let i = 0; i < 16; i++) {
    const [wordResponse, topicResponse] = await Promise.all([
      request.post(`${store}/words`, {data:{term:`Test woord ${i}`,level:'A2',part_of_speech:'noun',phonetic:'/ʋoːrt/',meanings:[{language_id:course.native_language.id,value:'Anlam'}]}}),
      request.post(`${store}/topics`, {data:{title:`Test onderwerp ${i}`,level:'B2',description:'Örnek açıklama.',label_ids:[label.id]}}),
    ])
    expect(wordResponse.status()).toBe(201)
    expect(topicResponse.status()).toBe(201)
  }
  await page.addInitScript(() => {
    localStorage.setItem('lingua.uiLang', 'tr')
    Object.defineProperty(speechSynthesis, 'getVoices', {
      value: () => [{lang:'nl-NL',name:'Test Dutch',default:true}],
    })
  })
  await page.route('**/stats/daily', route => route.fulfill({json:[]}))
  const agendaTotals = {word_review:3,topic_review:2,word_learning:17,topic_learning:1}
  await page.route('**/learning-path/agenda?**', route => {
    const params = new URL(route.request().url()).searchParams
    const group = params.get('group') as keyof typeof agendaTotals
    const word = group.startsWith('word_')
    const total = agendaTotals[group]
    const size = Number(params.get('page_size'))
    const items = Array.from({length:Math.min(total,size)}, (_,i) => ({
      id:i + 1, title:`${word ? 'Kelime' : 'Konu'} ${i + 1}`, detail:'Uzun bir örnek açıklama. '.repeat(9), level:'A2',
    }))
    return route.fulfill({json:{items,total,page:1,page_size:size}})
  })
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  for (const width of [1440, 390]) {
    await page.setViewportSize({width,height:900})
    await page.goto(`${path}/today`)
    await expect(page.locator('.today-week-empty')).toHaveText('Bu hafta henüz çalışma kaydı yok.')
    await expect(page.locator('.desk-week')).toHaveCount(0)
    await expect(page.locator('.today-week-strip .is-today')).toHaveCount(1)
    const preview = page.locator('.today-agenda-section .today-entry-card').first()
    await expect(preview).toHaveCSS('text-align','start')
    expect((await preview.boundingBox())!.height).toBeGreaterThanOrEqual(160)
    expect((await preview.boundingBox())!.height).toBeLessThanOrEqual(180)
    const todayTitles = page.locator('.today-agenda-group h2, .today-week-heading h2')
    await expect(todayTitles.first()).toHaveCSS('font-size','27px')
    expect(await todayTitles.evaluateAll(elements => elements.every(el => getComputedStyle(el,'::before').content === 'none'))).toBeTruthy()
    const subheading = page.locator('#today-word_review')
    await expect(subheading).toHaveCSS('font-weight','600')
    await expect(subheading).toHaveCSS('font-size','16px')
    expect(await subheading.evaluate(el => getComputedStyle(el,'::after').content)).toBe('none')
    await expect(page.locator('.today-agenda').first()).toHaveCSS('margin-top','16px')
    await expect(page.locator('.today-agenda-section > header').first()).toHaveCSS('margin-bottom','12px')

    const step = width === 1440 ? 6 : 5
    for (const [group,total] of Object.entries(agendaTotals)) {
      const section = page.locator(`.today-agenda-section[aria-labelledby="today-${group}"]`)
      const stack = Math.min(total - 1, 2)
      const deck = section.locator('.deck')
      await expect(section.locator('.today-agenda-count')).toHaveText(String(total))
      await expect(deck).toHaveAttribute('data-stack',String(stack))
      const layers = await deck.evaluate(el => {
        const front = getComputedStyle(el.querySelector('.today-entry-card')!)
        return ['::before','::after'].map(pseudo => {
          const style = getComputedStyle(el,pseudo)
          return style.content === 'none' ? null : {
            transform:style.transform,
            sameSize:style.width === front.width && style.height === front.height,
            sameRadius:style.borderRadius === front.borderRadius,
            pointerEvents:style.pointerEvents,
          }
        })
      })
      expect(layers).toEqual([step,2 * step].map((offset,index) => index < stack ? {
        transform:`matrix(1, 0, 0, 1, ${offset}, ${offset})`,sameSize:true,sameRadius:true,pointerEvents:'none',
      } : null))
    }
    const reviewDeck = page.locator('.today-agenda-section[aria-labelledby="today-word_review"] .deck')
    await reviewDeck.hover()
    const transform = (pseudo: string) => reviewDeck.evaluate((el, part) => getComputedStyle(el,part).transform,pseudo)
    if (width === 1440) {
      await expect(reviewDeck.locator('.today-entry-card')).toHaveCSS('transform','matrix(1, 0, 0, 1, 0, -3)')
      await expect.poll(() => transform('::before')).toBe('matrix(1, 0, 0, 1, 8, 8)')
      await expect.poll(() => transform('::after')).toBe('matrix(1, 0, 0, 1, 16, 16)')
      await page.emulateMedia({reducedMotion:'reduce'})
      await expect(reviewDeck.locator('.today-entry-card')).toHaveCSS('transform','none')
      await expect.poll(() => transform('::after')).toBe('matrix(1, 0, 0, 1, 12, 12)')
      await page.emulateMedia({reducedMotion:'no-preference'})
    } else {
      await expect(reviewDeck.locator('.today-entry-card')).toHaveCSS('transform','none')
      expect(await transform('::after')).toBe('matrix(1, 0, 0, 1, 10, 10)')
    }
    await page.mouse.move(1,1)
    expect(await noOverflow()).toBeTruthy()
    await page.screenshot({path:`../output/playwright/ui-today-${width}.png`,fullPage:true,animations:'disabled'})
    await expect(page.locator('.today-agenda-section[aria-labelledby="today-word_learning"] .today-show-all')).toHaveAttribute('href', `${path}/study/vocabulary?mode=learn&filter=due`)
    await expect(page.locator('.today-agenda-section[aria-labelledby="today-topic_review"] .today-show-all')).toHaveAttribute('href', `${path}/study/topics?mode=review`)

    const studyDesign = new Map<string, {search: string; card: string}>()
    const searchDesign = (el: Element) => {
      const {height, font, borderBottomColor, borderBottomWidth, borderRadius, backgroundColor, padding} = getComputedStyle(el)
      return JSON.stringify([height, font, borderBottomColor, borderBottomWidth, borderRadius, backgroundColor, padding])
    }
    const cardDesign = (el: Element) => {
      const {borderRadius, boxShadow, backgroundColor, padding} = getComputedStyle(el)
      return JSON.stringify([borderRadius, boxShadow, backgroundColor, padding])
    }
    for (const [route, mode] of [['words','vocabulary'],['topics','topics']]) {
      await page.goto(`${path}/study/${mode}?mode=learn`)
      const search = page.getByRole('searchbox')
      const unfocused = await search.evaluate(searchDesign)
      await search.click()
      await expect(search).toBeFocused()
      expect(await search.evaluate(searchDesign)).toBe(unfocused)
      studyDesign.set(route, {
        search: unfocused,
        card: await page.locator('.study-picker-fiche').first().evaluate(cardDesign),
      })
    }
    const headings = []
    for (const route of ['words','topics','stats','study']) {
      await page.goto(`${path}/${route}`)
      const heading = page.locator('.notebook-page-heading h1')
      await expect(heading).toBeVisible()
      headings.push(await heading.evaluate(el => {
        const {x,y} = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        return {x,y,size:style.fontSize,color:style.color}
      }))
      expect(await noOverflow(), `${route} @ ${width}`).toBeTruthy()
      if (route === 'words' || route === 'topics') {
        const search = page.locator('.notebook-list-toolbar input')
        await expect(search).toHaveCSS('height','44px')
        await expect(search).toHaveCSS('border-radius','0px')
        await expect(search).toHaveCSS('border-top-width','0px')
        await expect(search).toHaveCSS('border-bottom-width','1px')
        await expect(search).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
        expect(await search.evaluate(searchDesign)).toBe(studyDesign.get(route)!.search)
        await search.click()
        await expect(search).toBeFocused()
        expect(await search.evaluate(searchDesign)).toBe(studyDesign.get(route)!.search)
        const cards = page.locator('.notebook-list > li')
        const row = cards.first()
        expect(await row.evaluate(cardDesign)).toBe(studyDesign.get(route)!.card)
        const first = (await row.boundingBox())!
        const second = (await cards.nth(1).boundingBox())!
        expect(first.width).toBeCloseTo(second.width, 0)
        if (width === 1440) {
          expect(first.y).toBeCloseTo(second.y, 0)
          expect(first.height).toBeCloseTo(second.height, 0)
          expect(second.x).toBeGreaterThan(first.x + first.width)
        } else {
          expect(second.y).toBeGreaterThan(first.y + first.height)
        }
        await expect(row.locator('.notebook-card-position')).toHaveText('01')
        await expect(row.locator('.entry-status-control')).toBeVisible()
        await expect(row.locator('.entry-row-tools button')).toHaveCount(2)
        await row.locator('.entry-row-tools button[aria-expanded]').click()
        await expect(row.locator('.entry-action-popover')).toBeVisible()
        expect(await noOverflow()).toBeTruthy()
        await page.keyboard.press('Escape')
        await expect(row.locator('.notebook-entry-chip').first()).toHaveCSS('border-radius','8px')
        if (route === 'topics') {
          const sizes = await row.locator('.notebook-entry-chip').evaluateAll(chips => chips.map(chip => [chip.getBoundingClientRect().height, getComputedStyle(chip).fontSize]))
          expect(sizes).toEqual([[24,'12px'],[24,'12px']])
          await expect(row.getByText('Örnek açıklama.', {exact:true})).toBeVisible()
        } else {
          await expect(row.getByText('Anlam', {exact:true})).toBeVisible()
          await expect(row.getByText('/ʋoːrt/', {exact:true})).toBeVisible()
          await expect(row.getByText('İsim', {exact:true})).toBeVisible()
          await expect(row.getByRole('button',{name:/^Seslendir:/})).toBeVisible()
          await expect(row.getByRole('button',{name:/^Yavaş seslendir:/})).toBeVisible()
        }
        const panel = page.locator('.notebook-detail-panel')
        if (width === 1440) {
          await expect(panel).toHaveCSS('position','sticky')
          await expect(panel).toHaveCSS('overflow-y','auto')
          await page.evaluate(() => window.scrollTo(0, 350))
          await expect.poll(async () => (await panel.boundingBox())?.y).toBe(24)
          await page.evaluate(() => window.scrollTo(0, 0))
        } else await expect(panel).toBeHidden()
      } else {
        const titles = page.locator('.notebook-section-title')
        await expect(titles.first()).toHaveCSS('font-size','27px')
        expect(await titles.evaluateAll(elements => elements.every(el => {
          const line = getComputedStyle(el,'::after')
          return line.width === '32px' && line.height === '3px' && getComputedStyle(el,'::before').content === 'none'
        }))).toBeTruthy()
      }
      await page.screenshot({path:`../output/playwright/ui-${route}-${width}.png`,fullPage:true})
    }
    expect(headings).toEqual(Array.from({length:4}, () => headings[0]))
  }
})

test('manual word selection reaches later pages and preserves selections', async ({page}) => {
  await page.route('**/words/page?**', async route => {
    const url = new URL(route.request().url())
    const pageNumber = Number(url.searchParams.get('page'))
    const search = url.searchParams.get('search')
    const start = search ? 104 : (pageNumber-1)*25
    const count = search ? 1 : Math.min(25,105-start)
    await route.fulfill({json:{items:Array.from({length:count},(_,i)=>({id:start+i+1,term:`Selection ${start+i}`,primary_meaning:'Meaning',level:'A1'})),page:pageNumber,page_size:25,total:search?1:105,total_pages:search?1:5}})
  })
  await page.goto(`/languages/notebook-${cid}/study/writing`)
  await expect(page.locator('.reading-sources')).toContainText(en.reading.freeHint_writing)
  await page.getByRole('button',{name:en.studio.sources.notebook,exact:true}).click()
  const words = page.locator('.reading-source-card').first()
  await words.getByRole('button',{name:en.reading.options.manual,exact:true}).click()
  await words.getByRole('checkbox').first().check()
  for (let i=0;i<4;i++) await words.getByRole('button',{name:en.words.nextPage,exact:true}).click()
  await expect(words.locator('.reading-pick-list')).toContainText('Selection 104')
  await expect(words.locator('.reading-picked-chips')).toContainText('Selection 0')
  await words.getByRole('checkbox').last().check()
  await words.getByRole('searchbox').fill('104')
  await expect(words.locator('.reading-pick-list')).toContainText('Selection 104')
  await expect(words.getByRole('checkbox').last()).toBeChecked()
  await expect(words.locator('.reading-picked-chips')).toContainText('Selection 0')
})

test('failed carry shows retry and preserves the writing draft', async ({page}) => {
  await page.goto(`/languages/notebook-${cid}/study/writing`)
  await page.getByRole('button',{name:en.studio.start,exact:true}).click()
  await page.locator('.studio-editor').fill('Keep this writing when switching fails.')
  await page.route(`**/languages/${cid}/practice`, route => route.request().method()==='POST' ? route.fulfill({status:503,json:{detail:{code:'provider_unavailable'}}}) : route.continue())
  await page.locator('.studio-carry').getByRole('button',{name:en.studio.modes.chat,exact:true}).click()
  await expect(page.locator('.studio-error')).toBeVisible()
  await expect(page.locator('.studio-editor')).toHaveValue('Keep this writing when switching fails.')
  await expect(page.getByRole('button',{name:en.insights.retry,exact:true})).toBeVisible()
  await page.getByRole('button',{name:en.insights.retry,exact:true}).click()
  await expect(page.locator('.studio-error')).toBeVisible()
})


test('writing renders evidence and derived task status instead of contradictory summary', async ({page}) => {
  await page.goto(`/languages/notebook-${cid}/study/writing`)
  await page.getByRole('button',{name:en.studio.start,exact:true}).click()
  await page.locator('.studio-editor').fill('My sister uses a wheelchair.')
  await page.route('**/practice/*/actions',async route => {
    if (route.request().postDataJSON().action !== 'evaluate') {await route.continue();return}
    const session = await (await page.request.get(route.request().url().replace('/actions',''))).json()
    session.state.feedback = {summary:'Everything is complete!',strengths:[],improvements:[],revision:'',task_status:'incomplete',requirements:[{requirement:'Ask about wheelchair access',status:'missing',evidence:'My sister uses a wheelchair.',explanation:'A statement is not a question about access.'}]}
    session.state.assignment = {title:'Museum letter',prompt:'Write a letter.',requirements:['Ask about wheelchair access','Write 80–120 words']}
    session.state.versions = [{text:session.state.draft,feedback:session.state.feedback}]
    session.state.feedback.revision_needs_review = true
    await route.fulfill({json:session})
  })
  await page.getByRole('button',{name:en.studio.evaluate,exact:true}).click()
  await expect(page.locator('.writing-task-status')).toHaveText(en.writingReview.incomplete)
  await page.locator('.writing-requirement-details > summary').click()
  await expect(page.locator('.writing-review .writing-requirement')).toContainText(en.writingReview.missing)
  await expect(page.locator('.writing-review .writing-requirement blockquote')).toHaveText('My sister uses a wheelchair.')
  await expect(page.locator('.studio-feedback')).not.toContainText('Everything is complete!')
  await expect(page.locator('.writing-requirements')).toContainText('Write 80–120 words')
  await expect(page.getByText(en.writingReview.revisionWarning)).toBeVisible()
  await expect(page.getByText(en.writingReview.stale)).toHaveCount(0)
  await page.locator('.studio-editor').fill('I would like information about wheelchair access.')
  await expect(page.getByText(en.writingReview.stale)).toBeVisible()
  await page.getByRole('button',{name:en.studio.evaluate,exact:true}).click()
  await expect(page.getByText(en.writingReview.stale)).toHaveCount(0)
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  await page.screenshot({path:'../output/playwright/writing-evidence-mobile.png',fullPage:true})
})


test('listening history opens from the heading and groups clickable records by date', async ({page,request}, testInfo) => {
  const topic = 'Morning conversations around the train station'
  const passage = 'We meet at the station. The train leaves after lunch.'
  const practicePath = `${backend}/languages/${cid}/practice`
  const first = await request.post(practicePath,{data:{mode:'listening',source:'free',level:'A2',listening_title:topic,material:passage}})
  const second = await request.post(practicePath,{data:{mode:'listening',source:'free',level:'B1',topic:'An evening at the library'}})
  expect(first.ok()).toBeTruthy()
  expect(second.ok()).toBeTruthy()
  const {id} = await first.json()
  const other = await second.json()
  try {
    const generated = await request.post(`${practicePath}/${id}/actions`,{data:{action:'generate',revision:0}})
    expect(generated.ok()).toBeTruthy()
    const audio = await request.post(`${practicePath}/${id}/audio`)
    expect(audio.ok()).toBeTruthy()
    const finished = await request.post(`${practicePath}/${other.id}/actions`,{data:{action:'finish',revision:other.revision}})
    expect(finished.ok()).toBeTruthy()
    await page.setViewportSize({width:1440,height:1000})
    await page.goto('/languages/en-tr/study/listening')
    await expect(page.locator('.listening-setup .study-mode-choice').getByRole('button')).toHaveCount(2)
    await page.locator('.listening-setup > header').getByRole('link',{name:en.listening.history,exact:true}).click()
    await expect(page).toHaveURL(/\/listening\/history$/)
    await expect(page.getByRole('heading',{name:en.listening.history,level:1})).toBeVisible()
    await expect(page.locator('.reading-history-header a')).toHaveCount(0)
    await page.goto('/languages/en-tr/study/listening/history?status=completed&size=25')
    const history = page.getByRole('region',{name:en.listening.history})
    const search = history.getByRole('searchbox',{name:en.reading.history.search})
    const open = history.getByRole('link',{name:topic,exact:true})
    const row = history.getByRole('listitem').filter({has:page.getByRole('link',{name:topic,exact:true})})
    await expect(history.locator('.study-history-day').filter({has:page.getByRole('link',{name:topic,exact:true})})
      .getByRole('heading',{level:2})).toBeVisible()
    await expect(history.getByRole('listitem')).toHaveCount(2)
    await expect(history.getByRole('combobox')).toHaveCount(1)
    await expect(history.getByRole('listitem').first()).toContainText('An evening at the library')
    await history.getByRole('combobox',{name:new RegExp(en.listening.sort)}).click()
    await history.getByRole('option',{name:en.listening.oldest,exact:true}).click()
    await expect(history.getByRole('listitem').first()).toContainText(topic)
    await expect(history.locator('.study-history-open, .listening-history-excerpt, .study-history-meta time')).toHaveCount(0)
    await expect(row.locator('.study-history-meta > *')).toHaveText(['0:04','A2'])
    await expect(history.getByRole('listitem').filter({hasText:'An evening at the library'})
      .locator('.study-history-meta > *')).toHaveText(['B1'])
    await expect(open).toHaveAttribute('href',new RegExp(`/listening/${id}\\?sort=oldest$`))
    await search.hover()
    const background = await row.evaluate(element=>getComputedStyle(element).backgroundColor)
    await open.hover()
    await expect(row).not.toHaveCSS('background-color',background)
    await search.hover()
    await search.focus()
    await page.keyboard.press('Tab')
    await open.focus()
    await expect(open).toBeFocused()
    await expect(row).not.toHaveCSS('background-color',background)
    await search.focus()
    await expect(search).toHaveCSS('outline-style','none')
    await expect(search).toHaveCSS('box-shadow','none')
    await open.hover()
    await testInfo.attach('listening-history-desktop',{body:await page.screenshot(),contentType:'image/png'})

    await search.fill('missing title')
    await expect(history.getByRole('heading',{name:en.listening.noMatches})).toBeVisible()
    await search.fill('train station')
    await expect(open).toBeVisible()
    await expect(search).toBeFocused()
    await expect(history.getByRole('listitem')).toHaveCount(1)
    await page.setViewportSize({width:390,height:840})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy()
    await open.scrollIntoViewIfNeeded()
    await testInfo.attach('listening-history-mobile',{body:await page.screenshot(),contentType:'image/png'})
    await open.click()
    await expect(page).toHaveURL(new RegExp(`/listening/${id}\\?sort=oldest&q=train`))
    await expect(page.getByRole('heading',{name:topic,exact:true})).toBeVisible()
    await page.getByRole('link',{name:en.common.back,exact:true}).click()
    await expect(page).toHaveURL(/\/listening\/history\?sort=oldest&q=train/)
    await history.getByRole('button',{name:en.listening.deleteNamed.replace('{{title}}',topic),exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:en.common.yes,exact:true}).click()
    await expect(open).toHaveCount(0)
    await page.goto('/languages/en-tr/study/listening?view=history')
    await expect(page).toHaveURL(/\/listening\/history$/)
    await page.getByRole('link',{name:en.common.back,exact:true}).click()
    await expect(page).toHaveURL(/\/listening$/)
  } finally {
    await request.delete(`${practicePath}/${id}`)
    await request.delete(`${practicePath}/${other.id}`)
  }
})

test('changing interface language preserves the loaded listening audio', async ({page,request}) => {
  const session = await (await request.post(`${backend}/languages/${cid}/practice`, {data:{mode:'listening',source:'free',level:'A2'}})).json()
  session.has_audio = true
  session.state.material = {title:'Listening test',passage:'Test audio.',questions:[]}
  const sessionPath = `${backend}/languages/${cid}/practice/${session.id}`
  const audioPath = `${sessionPath}/audio`
  await page.route(sessionPath, route => route.fulfill({json:session}))
  const wav = Buffer.alloc(32044)
  wav.write('RIFF',0); wav.writeUInt32LE(32036,4); wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(16000,24); wav.writeUInt32LE(32000,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34)
  wav.write('data',36); wav.writeUInt32LE(32000,40)
  await page.route(audioPath, route => route.fulfill({contentType:'audio/wav',body:wav}))
  let audioRequests = 0
  page.on('request', req => {if(req.url() === audioPath) audioRequests++})
  await page.goto(`/languages/notebook-${cid}/study/listening/${session.id}`)
  const audio = page.locator('audio')
  await expect(audio).toHaveAttribute('src', /^blob:/)
  const source = await audio.getAttribute('src')
  const count = audioRequests
  await page.locator('.ui-language-trigger').click()
  await page.getByRole('button',{name:'Türkçe',exact:true}).click()
  await expect(page.locator('html')).toHaveAttribute('lang','tr')
  await expect(audio).toHaveAttribute('src', source!)
  expect(audioRequests).toBe(count)
})

test('listening prepares a generated passage and returns to setup without opening the questions', async ({page,request}) => {
  await page.goto('/languages/en-tr/study/listening')
  await expect(page.getByRole('button',{name:en.studio.input.generate,exact:true})).toHaveAttribute('aria-pressed','true')
  await page.getByRole('button',{name:en.reading.topicCustom,exact:true}).click()
  const topic = page.getByRole('textbox',{name:en.reading.topic,exact:true})
  await topic.click()
  await expect(topic).toHaveCSS('border-top-color','rgb(86, 120, 140)')
  await expect(topic).toHaveCSS('outline-style','none')
  await page.getByRole('button',{name:en.reading.topicAutomatic,exact:true}).click()
  const durations = page.getByRole('group',{name:en.listening.duration,exact:true})
  await expect(durations.getByRole('button')).toHaveCount(5)
  await expect(durations.getByRole('button',{name:/2 min/})).toHaveAttribute('aria-pressed','true')
  await durations.getByRole('button',{name:/3 min/}).click()
  await page.getByRole('combobox',{name:new RegExp('^' + en.reading.theme + ' ')}).click()
  await page.getByRole('option',{name:en.reading.options.science,exact:true}).click()
  await page.getByRole('combobox',{name:new RegExp('^' + en.reading.format + ' ')}).click()
  await page.getByRole('option',{name:en.reading.options.news,exact:true}).click()
  let audioRequests = 0
  page.on('request', req => {
    if (req.method() === 'POST' && /\/practice\/\d+\/audio$/.test(req.url())) audioRequests++
  })
  await page.route('**/practice/*/actions', async route => {
    if (route.request().postDataJSON()?.action === 'listening_questions') {
      await route.fulfill({status:503,json:{detail:{code:'provider_unavailable'}}})
    } else await route.continue()
  })
  await page.getByRole('button',{name:en.listening.start,exact:true}).click()
  const preparation = page.locator('.listening-preparation')
  await expect(preparation.getByRole('alert')).toHaveText(en.studio.errors.provider_unavailable)
  await page.unroute('**/practice/*/actions')
  await preparation.getByRole('button',{name:en.insights.retry,exact:true}).click()
  await expect(page.locator('audio')).toHaveAttribute('src',/^blob:/)
  expect(audioRequests).toBe(1)
  const id = Number(new URL(page.url()).pathname.split('/').at(-1))
  const url = `${backend}/languages/${cid}/practice/${id}`
  try {
    const saved = await (await request.get(url)).json()
    expect(saved.has_audio).toBe(true)
    expect(saved.state.listening_options).toEqual({duration_seconds:180,theme:'science',format:'news'})
    expect(saved.state.material.questions).toHaveLength(4)
    await expect(page.locator('#listening-questions')).toBeHidden()
    await page.getByRole('link',{name:en.common.back,exact:true}).click()
    await expect(page).toHaveURL(/\/listening$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {await request.delete(url)}
})

test('listening offers the closest recording when the duration misses the target', async ({page,request}) => {
  await page.goto('/languages/en-tr/study/listening')
  await page.getByRole('group',{name:en.listening.duration,exact:true}).getByRole('button',{name:/5 min/}).click()
  await page.getByRole('button',{name:en.listening.start,exact:true}).click()
  await expect(page.getByRole('status')).toContainText(en.listening.durationDifference.replace('{{target}}','5:00').replace('{{actual}}','3:15'))
  await expect(page.locator('audio')).toHaveCount(0)
  await page.getByRole('button',{name:en.listening.acceptDuration,exact:true}).click()
  await expect(page.locator('audio')).toHaveAttribute('src',/^blob:/)
  const id = Number(new URL(page.url()).pathname.split('/').at(-1))
  await request.delete(`${backend}/languages/${cid}/practice/${id}`)
})

test('legacy completed listening still shows results when there is no saved audio', async ({page,request}) => {
  const practice = `${backend}/languages/${cid}/practice`
  const created = await request.post(practice,{data:{mode:'listening'}})
  expect(created.ok()).toBeTruthy()
  const {id, revision} = await created.json()
  const url = `${practice}/${id}`
  try {
    const prepared = await (await request.post(`${url}/actions`,{data:{action:'generate',revision}})).json()
    const graded = await (await request.post(`${url}/actions`,{data:{action:'answers',revision:prepared.revision,answers:[0,0,0,0]}})).json()
    const completed = await request.post(`${url}/actions`,{data:{action:'finish',revision:graded.revision}})
    expect(completed.ok()).toBeTruthy()
    await page.goto(`/languages/en-tr/study/listening/${id}`)
    await expect(page.getByText(en.listening.noAudio,{exact:true})).toBeVisible()
    await page.getByRole('button',{name:en.reading.showQuestions,exact:true}).click()
    await expect(page.locator('.reading-score')).toContainText('4 / 4 correct')
  } finally {await request.delete(url)}
})


test('writing requirements are visible before the first evaluation', async ({page}) => {
  await page.goto(`/languages/notebook-${cid}/study/writing`)
  await expect(page.locator('.reading-entry, .reading-own-text')).toHaveCount(0)
  await page.getByRole('button',{name:en.studio.start,exact:true}).click()
  const draft = page.locator('textarea.studio-editor')
  await expect(draft).toHaveValue('')
  await expect(draft).toHaveCSS('resize','none')
  const height = await draft.evaluate(element => element.clientHeight)
  await draft.fill('Long draft line\n'.repeat(35))
  const overflow = await draft.evaluate(element => {
    element.scrollTop = element.scrollHeight
    return {height:element.clientHeight, scrollTop:element.scrollTop}
  })
  expect(overflow.height).toBe(height)
  expect(overflow.scrollTop).toBeGreaterThan(0)
  await expect(page.locator('.writing-requirements')).toContainText('10–80 kelime yaz.')
  await expect(page.locator('.studio-feedback')).toHaveCount(0)
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
})


test('listening preserves own text, saves native playback rates and explains chosen answers', async ({page,request}) => {
  const source = '  We meet at the station.\n\nAnna brings her notebook. We talk about our plans and then take the train home.  '
  const title = 'Our train ride'
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/languages/en-tr/study/listening')
  await expect(page.locator('.listening-setup .study-mode-choice')).toBeVisible()
  await page.screenshot({path:'../output/playwright/listening-setup-refined.png',fullPage:true})
  await page.getByRole('button',{name:en.studio.input.own,exact:true}).click()
  await expect(page.getByRole('group',{name:en.listening.duration,exact:true})).toHaveCount(0)
  await page.getByRole('textbox',{name:en.reading.ownTitleLabel,exact:true}).fill(title)
  await expect(page.getByRole('button',{name:en.listening.start,exact:true})).toBeDisabled()
  await page.locator('.reading-own-text').fill(source)
  let audioGets=0, audioPosts=0, materialRequests=0
  page.on('request',req=>{
    if (/\/practice\/\d+\/audio$/.test(req.url())) {
      if(req.method()==='GET') audioGets++
      if(req.method()==='POST') audioPosts++
    }
    if (req.method() === 'POST' && req.url().endsWith('/actions') && req.postDataJSON()?.action === 'generate') materialRequests++
  })
  let releaseAudio!: () => void
  const heldAudio = new Promise<void>(resolve => {releaseAudio = resolve})
  await page.route('**/practice/*/audio', async route => {
    await heldAudio
    await route.fulfill({status:503,json:{detail:{code:'provider_unavailable'}}})
  }, {times:1})
  await page.getByRole('button',{name:en.listening.start,exact:true}).click()
  try {
    await expect(page.getByRole('status').filter({hasText:en.listening.preparing.audio})).toBeVisible()
    await expect(page.locator('.listening-player')).toHaveCount(0)
    const history = await request.get(`${backend}/languages/${cid}/practice/history-page`,{params:{mode:'listening',search:title}})
    expect((await history.json()).items).toEqual([])
  } finally {releaseAudio()}
  const preparation = page.locator('.listening-preparation')
  await expect(preparation.getByRole('alert')).toHaveText(en.studio.errors.provider_unavailable)
  await expect(page).toHaveURL(/\/listening$/)
  await preparation.getByRole('button',{name:en.insights.retry,exact:true}).click()
  await expect(page.locator('audio')).toHaveAttribute('src',/^blob:/)
  expect(audioPosts).toBe(2)
  expect(audioGets).toBe(0)
  expect(materialRequests).toBe(1)
  const sid=Number(new URL(page.url()).pathname.split('/').at(-1))
  const path=`${backend}/languages/${cid}/practice/${sid}`
  try {
    const saved = await (await request.get(path)).json()
    expect(saved.state.material.passage).toBe(source)
    expect(saved.state.listening_options).toBeUndefined()
    await expect(page.locator('.listening-player').getByRole('heading',{name:title,exact:true})).toBeVisible()
    await expect(page.getByRole('button',{name:en.studio.finish,exact:true})).toHaveCount(0)
    await expect(page.getByRole('button',{name:en.studio.hint,exact:true})).toHaveCount(0)
    await expect(page.locator('#listening-transcript')).toHaveAttribute('inert','')
    await expect(page.locator('#listening-questions')).toBeHidden()
    const transcriptButton = page.getByRole('button',{name:en.studio.transcript,exact:true})
    const questionButton = page.getByRole('button',{name:en.reading.showQuestions,exact:true})
    const transcriptCard = page.locator('.study-disclosure').filter({has:page.locator('#listening-transcript')})
    const questionCard = page.locator('.study-disclosure').filter({has:questionButton})
    const transcriptBox = (await transcriptCard.boundingBox())!
    const questionBox = (await questionCard.boundingBox())!
    expect(questionBox.y).toBeGreaterThan(transcriptBox.y + transcriptBox.height)
    const questionPanel = page.locator('#listening-question-panel')
    await expect(questionPanel).toHaveCSS('transition-duration','0.24s, 0.2s, 0s')
    await expect(page.locator('#listening-transcript')).toHaveCSS('transition-duration','0.24s, 0.2s, 0s')
    await page.screenshot({path:'../output/playwright/listening-panels-closed.png',fullPage:true,animations:'disabled'})
    await transcriptButton.click()
    const transcript = page.locator('#listening-transcript')
    const transcriptTitle = transcript.getByRole('heading',{name:title,level:2,exact:true})
    await expect(transcriptTitle).toBeVisible()
    const transcriptText = transcript.locator('.listening-transcript-title + .listening-source')
    await expect(transcriptText).toHaveCSS('border-top-width','0px')
    expect(await transcriptText.textContent()).toBe(source)
    await transcriptCard.screenshot({path:'../output/playwright/listening-transcript-title.png',animations:'disabled'})
    await expect(questionPanel).toHaveAttribute('inert','')
    await questionButton.scrollIntoViewIfNeeded()
    const beforeQuestions = await page.evaluate(() => window.scrollY)
    await questionButton.click()
    await expect(page.getByRole('heading',{name:en.reading.questions,exact:true})).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(beforeQuestions)
    await expect(page.getByRole('button',{name:en.listening.hideTranscript,exact:true})).toHaveAttribute('aria-expanded','true')
    await page.getByRole('button',{name:en.reading.hideQuestions,exact:true}).click()
    await expect(page.locator('#listening-questions')).toBeHidden()
    await page.getByRole('button',{name:en.listening.hideTranscript,exact:true}).click()
    const speeds=page.getByRole('group',{name:en.studio.speed,exact:true})
    await expect(page.locator('audio')).toBeHidden()
    const playerBox=(await page.locator('.listening-player').boundingBox())!
    const controlBox=(await page.locator('.notebook-player-controls').boundingBox())!
    expect(controlBox.width).toBeGreaterThan(playerBox.width*.85)
    await expect(speeds.getByRole('button')).toHaveCount(7)
    await expect(page.locator('.listening-player .reading-select')).toHaveCount(0)
    for(const rate of [.5,.75,1,1.25,1.5,1.75,2]){
      const button=speeds.getByRole('button',{name:`${rate}×`,exact:true})
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed','true')
      expect(await page.locator('audio').evaluate((a:HTMLAudioElement)=>a.playbackRate)).toBe(rate)
    }
    await expect.poll(async()=> (await (await request.get(path)).json()).state.audio_speed).toBe(2)
    await speeds.getByRole('button',{name:'1×',exact:true}).click()
    await page.getByRole('button',{name:en.audioPlayer.play,exact:true}).click()
    await expect(page.getByRole('button',{name:en.audioPlayer.pause,exact:true})).toBeVisible()
    await page.getByRole('button',{name:en.audioPlayer.pause,exact:true}).click()
    await page.getByRole('button',{name:en.audioPlayer.mute,exact:true}).click()
    expect(await page.locator('audio').evaluate((a:HTMLAudioElement)=>a.muted)).toBeTruthy()
    await page.getByRole('button',{name:en.audioPlayer.unmute,exact:true}).click()
    const seek=page.getByRole('slider',{name:en.audioPlayer.seek,exact:true})
    await seek.focus()
    await seek.press('Home')
    await seek.press('ArrowRight')
    await expect.poll(async()=> (await (await request.get(path)).json()).state.audio_position).toBeCloseTo(.1,2)
    await page.getByRole('button',{name:en.audioPlayer.back,exact:true}).click()
    expect(await page.locator('audio').evaluate((a:HTMLAudioElement)=>a.currentTime)).toBe(0)
    await page.getByRole('button',{name:en.audioPlayer.forward,exact:true}).click()
    expect(await page.locator('audio').evaluate((a:HTMLAudioElement)=>a.currentTime)).toBe(4)
    await expect(page.locator('.listening-save-state')).toHaveCount(0)
    await page.getByRole('button',{name:en.reading.showQuestions,exact:true}).click()
    const questions=page.locator('#listening-questions fieldset')
    await page.route(`${path}/actions`,route=>route.fulfill({status:503,json:{detail:{code:'provider_unavailable'}}}),{times:1})
    const first=questions.first()
    await first.getByRole('radio').nth(1).check()
    await expect(page.locator('.listening-save-state')).toContainText(en.listening.saveError)
    await page.locator('.listening-save-state').getByRole('button',{name:en.insights.retry,exact:true}).click()
    await expect(page.locator('.listening-save-state')).toHaveCount(0)
    await first.getByRole('button',{name:en.reading.checkQuestion,exact:true}).click()
    await expect(first.getByRole('status')).toContainText(en.reading.verdictWrong)
    await expect(questions.nth(1).getByRole('radio').first()).toBeEnabled()
    await page.locator('audio').evaluate(element=>{
      const audio=element as HTMLAudioElement
      audio.playbackRate=1.5
      audio.currentTime=2
      audio.dispatchEvent(new Event('pause'))
    })
    await expect.poll(async()=> (await (await request.get(path)).json()).state.audio_speed).toBe(1.5)
    await expect.poll(async()=> (await (await request.get(path)).json()).state.audio_position).toBe(2)
    await page.reload()
    await expect.poll(()=>page.locator('audio').evaluate((a:HTMLAudioElement)=>a.currentTime)).toBe(2)
    expect(await page.locator('audio').evaluate((a:HTMLAudioElement)=>a.playbackRate)).toBe(1.5)
    await expect(page.getByRole('group',{name:en.studio.speed,exact:true}).getByRole('button',{name:'1.5×',exact:true})).toHaveAttribute('aria-pressed','true')
    await page.getByRole('button',{name:en.reading.showQuestions,exact:true}).click()
    await expect(first.locator('.is-wrong').first()).toContainText(en.reading.yourAnswer)
    await expect(first.locator('.is-correct')).toContainText(en.reading.correctAnswer)
    await expect(first.locator('.reading-question-feedback')).toContainText('Metinde kafede buluşulduğu söylenmiyor.')
    for(let i=1;i<4;i++) {
      await questions.nth(i).getByRole('radio').first().check()
      await questions.nth(i).getByRole('button',{name:en.reading.checkQuestion,exact:true}).click()
      await expect(questions.nth(i).getByRole('status')).toContainText(en.reading.verdictCorrect)
    }
    await expect(page.locator('.reading-score')).toContainText('3 / 4 correct')
    await expect(page.locator('.reading-score li')).toHaveCount(4)
    expect((await (await request.get(path)).json()).status).toBe('completed')
    await first.getByRole('button',{name:en.reading.locateEvidence,exact:true}).click()
    await expect(page.locator('.listening-source mark')).toBeFocused()
    await expect(page.locator('.listening-source mark')).toHaveText('at the station')
    expect(await page.locator('.listening-source').textContent()).toBe(source)
    await page.getByRole('button',{name:en.reading.backToQuestion,exact:true}).click()
    await expect(first.locator('.reading-question-feedback')).toBeFocused()
    const candidate = {kind:'word', term:'notebook', meaning:'Defter', explanation:'Yazı yazmak için kullanılır.',
      reliable:true, existing_id:null, level:'A1', description:'', example:'Anna brings her notebook.', translation:'Anna defterini getiriyor.', token:'listening-word'}
    const lexicon = `${backend}/languages/${cid}/reading`
    await page.route(`${lexicon}/explain`,route=>{
      const selection = route.request().postDataJSON()
      expect(selection.passage).toBe(source)
      expect(source.slice(selection.start,selection.end)).toBe('notebook')
      return route.fulfill({json:candidate})
    })
    await page.route(`${lexicon}/prepare`,route=>route.fulfill({json:candidate}))
    await page.route(`${lexicon}/save`,route=>{
      expect(route.request().postDataJSON().tokens).toEqual(['listening-word'])
      return route.fulfill({json:{added:{words:1,topics:0}}})
    })
    const paragraph = page.locator('.listening-source p').nth(1)
    await paragraph.scrollIntoViewIfNeeded()
    await paragraph.evaluate(node=>{
      const content=node.firstChild!
      const offset=content.textContent!.indexOf('notebook')
      const range=document.createRange()
      range.setStart(content,offset); range.setEnd(content,offset+8)
      window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range)
    })
    await page.getByRole('button',{name:en.reading.explain,exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:en.reading.collectForReading,exact:true}).click()
    await page.getByRole('button',{name:`${en.reading.reviewRecords} 1`,exact:true}).click()
    await expect(page.getByRole('dialog').getByText('notebook',{exact:true})).toBeVisible()
    await page.getByRole('dialog').getByRole('button',{name:en.reading.saveNotebook,exact:true}).click()
    await expect(page.locator('.operation-notification-card')).toBeVisible()
    await page.getByRole('button',{name:en.listening.hideTranscript,exact:true}).click()
    await expect(page.locator('#listening-transcript')).toHaveAttribute('inert','')
    await page.evaluate(()=>window.scrollTo(0,0))
    await page.screenshot({path:'../output/playwright/listening-results-refined.png',fullPage:true})
    await page.setViewportSize({width:390,height:844})
    await transcriptButton.click()
    await expect(transcriptTitle).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
    await page.screenshot({path:'../output/playwright/listening-results-refined-mobile.png',fullPage:true})
    await page.emulateMedia({reducedMotion:'reduce'})
    await expect(questionPanel).toHaveCSS('transition-property','none')
    await page.getByRole('link',{name:en.common.back,exact:true}).click()
    await expect(page).toHaveURL(/\/listening$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {await request.delete(path)}
})


test('writing prepares its task, reviews edits with evidence and archives the latest draft', async ({page,request}) => {
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/languages/en-tr/study/writing')
  await page.getByRole('button',{name:en.studio.start,exact:true}).click()
  await expect(page.locator('.studio-editor')).toBeVisible()
  await expect(page.locator('.desk-title')).toHaveText('My favorite free time activity')
  await expect(page.locator('.writing-requirements')).toContainText('10–80 kelime yaz.')
  await expect(page.getByRole('button',{name:en.journey.writingPrompt,exact:true})).toHaveCount(0)
  const sid=Number(new URL(page.url()).pathname.split('/').at(-1))
  const path=`${backend}/languages/${cid}/practice/${sid}`
  const source='i like reading books. I read a book in my bedroom every evening.'
  await page.locator('.studio-editor').fill(source)
  await page.locator('.writing-hint-button').click()
  await expect(page.locator('.writing-task .studio-hint')).toContainText('Etkinliği nerede yaptığını')
  await page.getByRole('button',{name:en.studio.evaluate,exact:true}).click()
  await expect(page.locator('#writing-review-title')).toBeFocused()
  await expect(page.locator('.writing-corrections')).toContainText('I like')
  await expect(page.locator('.writing-strengths')).toBeVisible()
  await expect(page.getByRole('button',{name:en.studio.evaluate,exact:true})).toBeDisabled()
  await page.locator('.writing-requirement-details > summary').click()
  await expect(page.locator('.writing-review .writing-review-requirements')).toContainText('13 words')
  expect((await (await request.get(path)).json()).state.feedback.requirements.at(-1).status).toBe('met')
  await page.evaluate(()=>window.scrollTo(0,0))
  await page.screenshot({path:'../output/playwright/writing-workshop-desktop.png',fullPage:true})
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  await page.locator('.writing-task > details > summary').click()
  await page.locator('.writing-requirement-details > summary').click()
  await expect(page.locator('.skip-content')).not.toBeFocused()
  await page.evaluate(()=>window.scrollTo(0,0))
  await page.screenshot({path:'../output/playwright/writing-workshop-mobile.png'})
  const latest=source+' I enjoy quiet evenings.'
  await page.locator('.studio-editor').fill(latest)
  await expect(page.getByText(en.writingReview.stale)).toBeVisible()
  await page.getByRole('button',{name:en.studio.finish,exact:true}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button',{name:en.reading.history.finishAction,exact:true}).click()
  await expect(page).toHaveURL(/\/writing\/history$/)
  await page.getByRole('link',{name:'My favorite free time activity',exact:true}).click()
  await expect(page.locator('.studio-editor')).toHaveValue(latest)
  await expect(page.locator('.studio-editor')).toBeDisabled()
  const archive=Number(new URL(page.url()).pathname.split('/').at(-1))
  await request.delete(`${backend}/languages/${cid}/practice/${archive}`)
})

test('notebook pages use the shared gutters and keep controls within the viewport', async ({page}) => {
  const base = `/languages/notebook-${cid}`
  const screens = [
    {path: `${base}/today`, action: '.desk-quick button'},
    {path: `${base}/words`, action: '.notebook-heading .notebook-add-button'},
    {path: `${base}/topics`, action: '.notebook-heading .notebook-add-button'},
    {path: `${base}/stats`, action: '.insights-segments button'},
    {path: '/languages', action: '.notebook-library-header .btn-primary'},
    {path: '/settings', action: '.ai-sections button'},
  ]
  for (const width of [2560, 1920, 1440, 320]) {
    await page.setViewportSize({width, height:850})
    for (const {path, action} of screens) {
      await page.goto(path)
      await expect(page.locator('.spread-heading h1')).toBeVisible()
      const pageBounds = (await page.locator('.notebook-spread').boundingBox())!
      const gutter = width >= 1120 ? Math.min(width * .073, 144) : 16
      const main = (await page.locator('#main-content').boundingBox())!
      const header = (await page.locator('.notebook-header').boundingBox())!
      expect(main.width, path).toBeCloseTo(Math.min(header.width, 1920), 0)
      expect(main.x, path).toBeCloseTo((header.width - main.width) / 2, 0)
      expect(pageBounds.x, path).toBeCloseTo(main.x + gutter, 0)
      expect(pageBounds.x + pageBounds.width, path).toBeCloseTo(main.x + main.width - gutter, 0)
      const control = page.locator(action).first()
      await expect(control).toBeVisible()
      const bounds = (await control.boundingBox())!
      expect(bounds.x, path).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width, path).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(1)
    }
  }
})
