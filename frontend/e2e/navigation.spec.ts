import {test, expect} from '@playwright/test'

for (const variant of [{name:'desktop',width:1440,reduced:false},{name:'mobile',width:390,reduced:false},{name:'reduced motion',width:1440,reduced:true}]) {
test(`first return from startup preserves the notebook while loading (${variant.name})`, async ({page,request}) => {
  await page.setViewportSize({width:variant.width,height:900})
  await page.emulateMedia({reducedMotion:variant.reduced ? 'reduce' : 'no-preference'})
  const backend = 'http://127.0.0.1:8012'
  const response = await request.post(backend+'/languages',{data:{target:{code:'en',name:'English'},native:{code:'tr',name:'Turkish'}}})
  const course = response.status() === 201 ? await response.json() : (await (await request.get(backend+'/languages')).json()).find((c:{code:string;native_language:{code:string}})=>c.code==='en' && c.native_language.code==='tr')
  await page.addInitScript(slug=>localStorage.setItem('lingua.courseSlug',slug),`notebook-${course.id}`)
  let release!:()=>void
  let requested!:()=>void
  const held = new Promise<void>(resolve=>{release=resolve})
  const loading = new Promise<void>(resolve=>{requested=resolve})
  await page.route('**/src/pages/LanguagesPage.tsx*',async route=>{requested();await held;await route.continue()})
  await page.goto('/')
  await expect(page.locator('[data-notebook-ready]')).toBeVisible()
  await expect(page.locator('.desk-quick')).toBeVisible()
  await expect(page.locator('.today-agenda-section.is-empty')).toHaveCount(4)
  await expect(page.locator('.today-week-strip')).toBeVisible()
  const footerTop = (await page.locator('.notebook-footer').boundingBox())!.y
  await page.locator('.notebook-back').click()
  await loading
  try {
    await expect(page.locator('.desk-quick')).toBeVisible()
    expect((await page.locator('.notebook-footer').boundingBox())!.y).toBeCloseTo(footerTop,0)
    await expect(page.locator('main > p[role="status"], main > div > p[role="status"]')).toHaveCount(0)
  } finally {release()}
  await expect(page.locator('[data-library-ready]')).toBeVisible()
  if (!variant.reduced) await expect(page.locator('.book-transition[data-direction="close"]')).toBeVisible()
  await expect(page.locator('.book-transition')).toHaveCount(0)
  await expect(page).toHaveURL(/\/languages$/)
})

}
