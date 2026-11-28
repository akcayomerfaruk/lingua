import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'
const en=JSON.parse(readFileSync(new URL('../src/i18n/en.json',import.meta.url),'utf8'))
const backend='http://127.0.0.1:8012'

test('word speech plays directly at normal and half speed across list, details, reader and journal',async({page,request})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('lingua.uiLang','en')
    const w=window as unknown as Record<string,unknown>
    w.speechCalls=[];w.speechCancels=0;w.speechPauses=0;w.speechResumes=0
    w.SpeechSynthesisUtterance=class {text:string;rate=1;constructor(text:string){this.text=text}}
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      getVoices:()=>[{lang:'en-US',name:'Test Natural',default:true}],addEventListener(){},removeEventListener(){},
      speak(utterance:unknown){(w.speechCalls as unknown[]).push(utterance)},
      cancel(){w.speechCancels=Number(w.speechCancels)+1},pause(){w.speechPauses=Number(w.speechPauses)+1},resume(){w.speechResumes=Number(w.speechResumes)+1},
    }})
  })
  const result=await request.post(`${backend}/languages`,{data:{target:{code:'en',name:'English',native_name:'English'},native:{code:'tr',name:'Turkish',native_name:'Türkçe'}}})
  const course=result.status()===201?await result.json():(await(await request.get(`${backend}/languages`)).json()).find((c:{code:string;native_language:{code:string};helper_languages:unknown[]})=>c.code==='en'&&c.native_language.code==='tr'&&!c.helper_languages.length)
  const text='Sound controls example'
  const word=await(await request.post(`${backend}/languages/${course.id}/words`,{data:{
    term:text,part_of_speech:'noun',level:'A1',
    meanings:[{language_id:course.native_language.id,value:'Ses örneği'}],
    definition_target:'An example for a playback test.',
    example_sentence:'This is a sound controls example.',
    phonetic:'/saʊnd/',pronunciation_note_native:'Ünlü sese dikkat et.',
    synonyms:'sample',
  }})).json()
  await page.goto('/languages/en-tr/words')
  const rowAudio=page.locator('.notebook-row-meta')
  await rowAudio.getByRole('button',{name:`${en.words.speakSlow}: ${text}`,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55*.5)
  await expect(page).toHaveURL(/\/words$/)
  await rowAudio.getByRole('button',{name:`${en.words.speak}: ${text}`,exact:true}).click()
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55)
  await page.setViewportSize({width:320,height:780})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  await page.screenshot({path:'../output/playwright/word-list-slow-icon.png',fullPage:true})
  await page.setViewportSize({width:1440,height:920})
  await page.getByRole('button',{name:text,exact:true}).click()
  const preview = page.locator('.entry-detail')
  await preview.getByText(en.detail.pronunciation,{exact:true}).click()
  await preview.getByRole('button',{name:`${en.words.speak}: ${text}`,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55)
  const cancels=await page.evaluate(()=>(window as unknown as {speechCancels:number}).speechCancels)
  await preview.getByRole('button',{name:`${en.words.speak}: ${text}`,exact:true}).click()
  await expect(preview.locator('[aria-pressed=true]')).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as {speechCancels:number}).speechCancels)).toBe(cancels+1)
  await preview.getByRole('button',{name:`${en.words.speakSlow}: ${text}`,exact:true}).click()
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55*.5)
  await expect(preview.getByRole('button',{name:`${en.words.speakSlow}: ${text}`,exact:true})).toHaveAttribute('aria-pressed','true')
  await page.evaluate(()=>{const u=(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!;u.onboundary?.({charIndex:6} as SpeechSynthesisEvent)})
  await preview.getByRole('button',{name:`${en.words.speak}: ${text}`,exact:true}).click()
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.text)).toBe(text)
  await expect(preview.locator('[aria-pressed=true]')).toHaveCount(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.setViewportSize({width:320,height:780})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  await page.getByRole('button',{name:text,exact:true}).click()
  const mobileReader=page.getByRole('dialog',{name:text,exact:true})
  await mobileReader.getByText(en.detail.pronunciation,{exact:true}).click()
  await mobileReader.getByRole('button',{name:`${en.words.speakSlow}: ${text}`,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55*.5)
  await page.screenshot({path:'../output/playwright/word-detail-direct-speech-mobile.png',fullPage:true})
  await mobileReader.getByRole('button',{name:en.common.close,exact:true}).click()
  await expect(mobileReader).toHaveCount(0)
  await page.setViewportSize({width:1440,height:920})
  await expect(preview.locator('.entry-detail-group>h3, .entry-form-disclosure>summary')).toHaveText([
    en.editor.basics,en.editor.classification,en.editor.examples,en.detail.pronunciation,en.library.wordRelations,
  ])
  await expect(preview.locator('.entry-detail-group').first()).toContainText('An example for a playback test.')
  await preview.getByRole('button',{name:en.detail.expand,exact:true}).click()
  const reader = page.getByRole('dialog',{name:text,exact:true})
  await reader.getByText(en.detail.pronunciation,{exact:true}).click()
  await reader.getByRole('button',{name:`${en.words.speakSlow}: ${text}`,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55*.5)
  await reader.getByRole('button',{name:`${en.words.speak}: ${text}`,exact:true}).click()
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55)
  const readerCancels=await page.evaluate(()=>(window as unknown as {speechCancels:number}).speechCancels)
  await reader.getByRole('button',{name:en.common.close,exact:true}).click()
  await expect(reader).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as {speechCancels:number}).speechCancels)).toBeGreaterThan(readerCancels)
  const day=await page.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})
  await page.route('**/stats/daily',route=>route.fulfill({json:[{day,learned:1,reviewed:0,practiced:0}]}))
  await page.route('**/stats/activity?*',route=>route.fulfill({json:{day,learned_words:[word],reviewed_words:[],learned_topics:[],reviewed_topics:[],practice_modes:[]}}))
  await page.goto('/languages/en-tr/stats')
  await page.locator('.insights-word').filter({has:page.getByText(text,{exact:true})}).click()
  const journal=page.getByRole('dialog',{name:text,exact:true})
  await journal.getByRole('button',{name:`${en.words.speakSlow}: ${text}`,exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55*.5)
  await journal.getByRole('button',{name:`${en.words.speak}: ${text}`,exact:true}).click()
  expect(await page.evaluate(()=>(window as unknown as {speechCalls:SpeechSynthesisUtterance[]}).speechCalls.at(-1)!.rate)).toBeCloseTo(.55)
  await journal.getByRole('button',{name:en.common.close,exact:true}).click()
  await request.delete(`${backend}/languages/${course.id}/words/${word.id}`)
})
