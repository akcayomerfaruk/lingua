import {test, expect} from '@playwright/test'

test('tab navigation animates only the incoming page and slides one persistent tab indicator', async ({page, request}) => {
  const backend = 'http://127.0.0.1:8012'
  const response = await request.post(backend + '/languages', {
    data: {target:{code:'en',name:'English'},native:{code:'tr',name:'Turkish'}},
  })
  expect([201,409]).toContain(response.status())
  const course = response.status() === 201 ? await response.json() : (await (await request.get(backend + '/languages')).json()).find(
    (entry: {code:string;native_language:{code:string};helper_languages:unknown[]}) => entry.code === 'en' && entry.native_language.code === 'tr' && entry.helper_languages.length === 0,
  )
  const base = `/languages/notebook-${course.id}`
  await page.setViewportSize({width:1440,height:900})
  await page.goto(base + '/today')
  const main = page.locator('#main-content')
  const navigation = page.locator('.desk-navigation')
  const indicator = navigation.locator('.desk-nav-indicator')
  const active = navigation.locator('[aria-current="page"]')
  const firstHeader = await page.locator('.notebook-masthead').elementHandle()
  const firstIndicator = await indicator.elementHandle()
  await expect(main.locator('.today-page')).toBeVisible()
  const animationPaths: string[] = []
  let slides = 0
  await page.exposeFunction('recordPageAnimation', (path: string) => animationPaths.push(path))
  await page.exposeFunction('recordTabSlide', () => {slides++})
  await page.evaluate(() => {
    document.addEventListener('animationstart', event => {
      if (event.animationName === 'pageIn' && event.target instanceof HTMLElement) {
        void (window as Window & {recordPageAnimation: (path: string | undefined) => Promise<void>}).recordPageAnimation(event.target.dataset.pagePath)
      }
    })
    document.addEventListener('transitionrun', event => {
      if (event.propertyName === 'left' && event.target instanceof HTMLElement && event.target.matches('.desk-nav-indicator')) {
        void (window as Window & {recordTabSlide: () => Promise<void>}).recordTabSlide()
      }
    })
  })
  const indicatorAlignment = (mobile = false) => navigation.evaluate((nav, useIcon) => {
    const current = nav.querySelector('[aria-current="page"]')!
    const target = (useIcon ? current.querySelector('.desk-nav-icon')! : current).getBoundingClientRect()
    const pill = nav.querySelector('.desk-nav-indicator')!.getBoundingClientRect()
    return Math.max(...(['left','top','width','height'] as const).map(key => Math.abs(pill[key] - target[key])))
  }, mobile)
  await expect(main).toHaveCSS('animation-name','none')
  await expect.poll(() => indicatorAlignment()).toBeLessThan(1)
  await expect(indicator).toHaveCSS('transition-duration','0.25s, 0.25s')
  expect(await indicator.evaluate(el => el.getAnimations().length)).toBe(0)

  let releaseModule!: () => void
  let releaseWords!: () => void
  const heldModule = new Promise<void>(resolve => {releaseModule = resolve})
  const heldWords = new Promise<void>(resolve => {releaseWords = resolve})
  const moduleRequested = page.waitForRequest('**/src/pages/WordsPage.tsx*')
  await page.route('**/src/pages/WordsPage.tsx*', async route => {await heldModule; await route.continue()})
  await page.route('**/words/page?*', async route => {await heldWords; await route.continue()})
  try {
    await navigation.getByRole('link',{name:'Words',exact:true}).click()
    await moduleRequested
    await expect(main.locator('.today-page')).toBeVisible()
    expect(await firstHeader!.evaluate(el => el === document.querySelector('.notebook-masthead'))).toBeTruthy()
    releaseModule()
    await expect(main).toHaveAttribute('data-page-path',base + '/words')
    await expect(main.locator('.page-skeleton-sheet')).toBeVisible()
    await expect(main).toHaveCSS('animation-duration','0.24s')
    await expect.poll(() => animationPaths).toEqual([base + '/words'])
    releaseWords()
    await expect(main.locator('.page-skeleton-sheet')).toHaveCount(0)
  } finally {
    releaseModule()
    releaseWords()
  }
  await expect.poll(() => indicatorAlignment()).toBeLessThan(1)
  const wordsMain = await main.elementHandle()
  await main.getByRole('searchbox').fill('selected term')
  await expect(page).toHaveURL(/\?search=selected\+term/)
  await main.getByRole('button',{name:'Add word',exact:true}).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await wordsMain!.evaluate(el => el === document.getElementById('main-content'))).toBeTruthy()
  expect(animationPaths).toEqual([base + '/words'])

  for (const [label, path] of [['Topics','topics'],['Study','study'],['Journal','stats']]) {
    await navigation.getByRole('link',{name:label,exact:true}).click()
    await expect(main).toHaveAttribute('data-page-path',`${base}/${path}`)
    await expect(main).toHaveCSS('animation-duration','0.24s')
    await expect(active).toHaveText(label)
    await expect.poll(() => indicatorAlignment()).toBeLessThan(1)
  }
  await expect.poll(() => animationPaths).toEqual(['words','topics','study','stats'].map(path => `${base}/${path}`))
  await expect.poll(() => slides).toBe(4)
  expect(await firstHeader!.evaluate(el => el === document.querySelector('.notebook-masthead'))).toBeTruthy()
  expect(await firstIndicator!.evaluate(el => el === document.querySelector('.desk-nav-indicator'))).toBeTruthy()
  await page.setViewportSize({width:390,height:844})
  await expect.poll(() => indicatorAlignment(true)).toBeLessThan(1)
  await page.emulateMedia({reducedMotion:'reduce'})
  await navigation.getByRole('link',{name:'Today',exact:true}).click()
  await expect(main).toHaveAttribute('data-page-path',base + '/today')
  await expect(main).toHaveCSS('animation-name','none')
  await expect(indicator).toHaveCSS('transition-property','none')
  await expect.poll(() => indicatorAlignment(true)).toBeLessThan(1)
})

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
  if (variant.name === 'desktop') {
    await page.locator('.notebook-switcher-trigger').click()
    await page.getByRole('button', {name:'New notebook', exact:true}).click()
    const dialog = page.getByRole('dialog', {name:'Create a notebook'})
    await expect(dialog.locator('.notebook-setup-fields')).toHaveCSS('row-gap', '20px')
    await expect(dialog.locator('.notebook-language-trigger').first()).toHaveCSS('min-height', '56px')
    await expect(dialog.locator('.modal-footer')).toHaveCSS('display', 'flex')
    const actionInset = await dialog.locator('.notebook-setup-actions').evaluate(actions =>
      actions.getBoundingClientRect().right - actions.querySelector('button[type="submit"]')!.getBoundingClientRect().right,
    )
    expect(Math.abs(actionInset)).toBeLessThan(1)
    await expect(page).toHaveURL(new RegExp(`/languages/notebook-${course.id}/today$`))
    await page.screenshot({path:'../output/playwright/notebook-create-cold-start.png', animations:'disabled'})
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  }
  const footerTop = (await page.locator('.notebook-footer').boundingBox())!.y
  await page.locator('.notebook-switcher-trigger').click()
  await page.getByRole('link', {name:'All notebooks', exact:true}).click()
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

test('the responsive notebook menu switches sections safely and opens the existing creation dialog', async ({page, request, browser}) => {
  test.setTimeout(120000)
  const backend = 'http://127.0.0.1:8012'
  const courseIds: number[] = []
  const temporaryCourses: number[] = []
  for (const [code, name] of [['en', 'English'], ['it', 'Italian'], ['de', 'German'], ['es', 'Spanish']]) {
    const response = await request.post(backend + '/languages', {
      data: {target:{code, name}, native:{code:'tr', name:'Turkish'}},
    })
    expect([201, 409]).toContain(response.status())
    const course = response.status() === 201 ? await response.json() : (await (await request.get(backend + '/languages')).json()).find(
      (entry: {code:string; native_language:{code:string}; helper_languages:unknown[]}) =>
        entry.code === code && entry.native_language.code === 'tr' && entry.helper_languages.length === 0,
    )
    courseIds.push(course.id)
    if (code !== 'en' && response.status() === 201) temporaryCourses.push(course.id)
  }
  const [english, italian] = courseIds.map(id => `/languages/notebook-${id}`)
  const trigger = page.locator('.notebook-switcher-trigger')
  const nav = page.locator('.desk-navigation')
  const menu = page.locator('.notebook-switcher-panel')
  try {
    for (const width of [1440, 850, 390, 320]) {
      await page.setViewportSize({width, height:850})
      await page.goto(english + '/study')
      await expect(nav.getByRole('link')).toHaveCount(5)
      await expect(nav.getByRole('link', {name:'Study', exact:true})).toHaveAttribute('aria-current', 'page')
      await expect(nav).toHaveCSS('position', width <= 760 ? 'fixed' : 'relative')
      await expect(page.locator('.study-option')).toHaveCount(9)
      await expect(page.getByRole('link', {name:'Vocabulary practice', exact:true})).toHaveAttribute('href', english + '/study/vocabulary')
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
      if (width <= 760) {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        const footer = (await page.locator('.notebook-footer').boundingBox())!
        const bar = (await nav.boundingBox())!
        expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y + 1)
      }

      await nav.getByRole('link', {name:'Words', exact:true}).click()
      await expect(page).toHaveURL(english + '/words')
      await expect(nav.getByRole('link', {name:'Words', exact:true})).toHaveAttribute('aria-current', 'page')
      await trigger.click()
      await expect(menu.locator('[aria-current="true"]')).toContainText('English')
      await menu.locator('[aria-current="true"]').press('Escape')
      await expect(menu).toBeHidden()
      await expect.poll(() => trigger.evaluate(element => element === document.activeElement)).toBe(true)
      await trigger.click()
      await menu.getByRole('link', {name:/Italian/}).click()
      await expect(page).toHaveURL(italian + '/words')
      await expect(trigger).toHaveAccessibleName(/Italian/)
      await expect(menu).toBeHidden()
      await page.goBack()
      await expect(trigger).toHaveAccessibleName(/English/)
    }

    await page.goto(english + '/study/reading')
    await page.getByRole('button', {name:'Bring my own text', exact:true}).click()
    const draft = page.locator('.reading-own-text')
    await draft.fill('A reading draft I want to keep.')
    await trigger.click()
    await menu.getByRole('button', {name:'New notebook', exact:true}).click()
    await expect(page.getByRole('dialog')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(trigger).toBeFocused()
    await expect(page).toHaveURL(english + '/study/reading')
    await expect(draft).toHaveValue('A reading draft I want to keep.')
    await trigger.click()
    await menu.getByRole('link', {name:/Italian/}).click()
    const leave = page.getByRole('dialog')
    await expect(leave).toBeVisible()
    await leave.getByRole('button', {name:'Go back', exact:true}).click()
    await expect(page).toHaveURL(english + '/study/reading')
    await expect(draft).toHaveValue('A reading draft I want to keep.')
    await trigger.click()
    await menu.getByRole('link', {name:/Italian/}).click()
    await leave.getByRole('button', {name:'Leave without saving', exact:true}).click()
    await expect(page).toHaveURL(italian + '/study')

    await page.goto(english + '/today')
    await trigger.click()
    await menu.getByRole('button', {name:'New notebook', exact:true}).click()
    const creation = page.getByRole('dialog')
    await expect(creation).toBeFocused()
    await expect(page).toHaveURL(english + '/today')
    await creation.locator('[data-language-field="target"] button').click()
    await creation.getByRole('option', {name:/French/}).click()
    await creation.locator('[data-language-field="native"] button').click()
    await creation.getByRole('option', {name:/Turkish/}).click()
    await creation.locator('label[data-color="clay"]').click()
    await expect(creation.getByRole('radio', {name:'Terracotta'})).toBeChecked()
    const saved = page.waitForResponse(response => response.url() === backend + '/languages' && response.request().method() === 'POST')
    await creation.locator('button[type="submit"]').click()
    const created = await saved
    expect(created.status()).toBe(201)
    const createdCourse = await created.json()
    temporaryCourses.push(createdCourse.id)
    expect(createdCourse.color).toBe('clay')
    await expect(creation).toBeHidden()
    await expect(page).toHaveURL(english + '/today')
    await expect(trigger).toBeFocused()
    await expect(page.getByRole('status').filter({hasText:'Notebook created.'})).toBeVisible()
    await trigger.click()
    await expect(menu.getByRole('link', {name:/French/}).locator('.notebook-switcher-code')).toHaveAttribute('data-color', 'clay')
    await expect(menu.locator('[aria-current="true"]')).toContainText('English')
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()

    await nav.getByRole('link', {name:'Study', exact:true}).click()
    await trigger.click()
    await menu.getByRole('button', {name:'New notebook', exact:true}).click()
    await creation.locator('[data-language-field="target"] button').click()
    await creation.getByRole('option', {name:/German/}).click()
    await page.goBack()
    await expect(page).toHaveURL(english + '/today')
    await expect(creation.locator('[data-language-field="target"] button')).toContainText('German')
    await creation.getByRole('button', {name:'Cancel', exact:true}).click()
    await page.getByRole('dialog', {name:'Are you sure?'}).getByRole('button', {name:'Yes', exact:true}).click()
    await expect(creation).toBeHidden()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')

    await page.goto('/languages?create=1')
    await expect(page.locator('.notebook-course-form')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/languages$/)
    await expect(page.locator(`[data-notebook-slug="notebook-${createdCourse.id}"]`)).toHaveAttribute('data-color', 'clay')

    await page.setViewportSize({width:1920, height:900})
    await page.goto(english + '/study/vocabulary')
    await page.locator('.masthead-actions .ui-language-trigger').click()
    await page.getByRole('button', {name:'Türkçe', exact:true}).click()
    const name = trigger.locator('.notebook-switcher-name')
    await expect(name).toHaveText('İngilizce')
    for (const width of [320, 390, 1120, 1920]) {
      await page.setViewportSize({width, height:900})
      const clipped = await name.evaluate(element => {
        const range = document.createRange()
        range.selectNodeContents(element)
        const text = range.getBoundingClientRect()
        const label = element.getBoundingClientRect()
        return element.scrollWidth > element.clientWidth || text.top < label.top - 1 || text.bottom > label.bottom + 1
      })
      expect(clipped, `İngilizce at ${width}px`).toBe(false)
    }
    await expect(page.locator('.study-page-heading h1')).toBeVisible()
    await page.screenshot({path:'../output/playwright/vocabulary-wide-desktop.png', animations:'disabled'})
    await page.goto('/settings')
    await expect(page.locator('.studio-settings h1')).toBeVisible()
    await page.screenshot({path:'../output/playwright/settings-wide-desktop.png', animations:'disabled'})

    await page.emulateMedia({colorScheme:'dark'})
    await page.goto(english + '/study')
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 244, 240)')
    await expect(nav.getByRole('link')).toHaveText(['Bugün', 'Kelimeler', 'Konular', 'Çalışma', 'Günlük'])
    await expect(nav.locator('.desk-nav-indicator')).toHaveCSS('background-color', 'rgb(232, 238, 233)')
    await expect(page.getByRole('heading', {level:1})).toHaveText('Çalışma alanın')
    await expect(page.locator('.notebook-footer')).toHaveText('Kendi hızında, her gün biraz.')
    const groups = page.locator('.study-directory-group')
    const groupNames = ['Defterinden çalış', 'Oku ve dinle', 'Yaz ve konuş', 'Ses ve telaffuz']
    const cardNames = [['Kelime çalışması', 'Konu çalışması'], ['Okuma', 'Dinleme'], ['Yazı atölyesi', 'Sohbet', 'Konuşma'], ['Shadowing', 'Telaffuz']]
    const groupColors = ['rgb(47, 90, 67)', 'rgb(58, 91, 110)', 'rgb(122, 90, 56)', 'rgb(154, 79, 59)']
    const cardShadow = 'rgba(38, 45, 40, 0.12) 0px 20px 44px 0px'
    await expect(groups.locator('h2')).toHaveText(groupNames)
    await page.evaluate(async () => { await document.fonts.ready })
    const pairs = page.locator('.study-directory-pair')
    const wordsPage = await page.context().newPage()
    await wordsPage.goto(new URL(english + '/words', page.url()).href)
    const headingLayout = (target: typeof page) => target.locator('.notebook-page-heading').evaluate(heading => {
      const area = document.querySelector('#main-content')!
      const {width, x} = area.getBoundingClientRect()
      const {maxWidth, paddingInlineStart, paddingInlineEnd} = getComputedStyle(area)
      const text = [...heading.querySelectorAll('h1, p')].map(element => {
        const {fontFamily, fontSize, color, lineHeight, letterSpacing} = getComputedStyle(element)
        const {x, y} = element.getBoundingClientRect()
        return {fontFamily, fontSize, color, lineHeight, letterSpacing, x, y}
      })
      return {width, x, maxWidth, paddingInlineStart, paddingInlineEnd, text}
    })
    for (const width of [1440, 1600, 2200]) {
      await page.setViewportSize({width,height:900})
      await wordsPage.setViewportSize({width,height:900})
      const words = await headingLayout(wordsPage)
      expect(await headingLayout(page)).toEqual(words)
      const layout = await pairs.evaluateAll(rows => rows.map(row => {
        const sections = [...row.querySelectorAll('.study-directory-group')]
        return {
          bounds: row.getBoundingClientRect().toJSON(),
          sections: sections.map(section => section.getBoundingClientRect().toJSON()),
          cards: [...row.querySelectorAll('.study-option')].map(card => ({
            width: card.getBoundingClientRect().width,
            height: card.getBoundingClientRect().height,
            top: card.getBoundingClientRect().top,
            actionBottom: card.querySelector('.study-option-arrow')!.getBoundingClientRect().bottom,
          })),
        }
      }))
      for (const {bounds, sections:[left, right], cards} of layout) {
        expect(bounds.left).toBeCloseTo(words.x + parseFloat(words.paddingInlineStart), 1)
        expect(bounds.right).toBeCloseTo(words.x + words.width - parseFloat(words.paddingInlineEnd), 1)
        expect(right.top).toBeCloseTo(left.top)
        expect(right.left - left.right).toBeCloseTo(40)
        for (const card of cards) {
          expect(Math.abs(card.width - layout[0].cards[0].width)).toBeLessThan(1)
          expect(Math.abs(card.height - layout[0].cards[0].height)).toBeLessThan(1)
          expect(Math.abs(card.actionBottom - card.top - (cards[0].actionBottom - cards[0].top))).toBeLessThan(1)
        }
      }
      expect(layout[1].bounds.top - layout[0].bounds.bottom).toBeCloseTo(40)
      const [, chat, speaking, shadowing] = layout[1].cards
      expect(speaking.top > chat.top, `${width}px speaking card wrap`).toBe(true)
      expect(shadowing.top).toBeCloseTo(chat.top)
      expect(layout[0].cards[0].width).toBeCloseTo((layout[0].bounds.width - 72) / 4, 1)
      await page.screenshot({path:`../output/playwright/study-pairs-${width}.png`,fullPage:true,animations:'disabled'})
    }
    await wordsPage.close()
    for (const [width, columns, stacked] of [[1201,2,false],[1200,3,true],[901,3,true],[900,2,true],[640,1,true]] as const) {
      await page.setViewportSize({width,height:900})
      const [first, second] = await groups.evaluateAll(items => items.slice(0,2).map(item => item.getBoundingClientRect().toJSON()))
      expect(second.top > first.top, `${width}px group layout`).toBe(stacked)
      const columnsCss = await groups.nth(2).locator('.study-directory-options').evaluate(row => getComputedStyle(row).gridTemplateColumns)
      expect(columnsCss.split(' ')).toHaveLength(columns)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    await page.setViewportSize({width:1920,height:900})
    for (const [index, color] of groupColors.entries()) {
      const group = groups.nth(index)
      await expect(group.locator('h3')).toHaveText(cardNames[index])
      const row = group.locator('.study-directory-options')
      await expect(row).toHaveCSS('gap', '16px')
      const card = group.locator('.study-option').first()
      const action = card.locator('.study-option-arrow')
      await expect(card).toHaveCSS('border-radius', '22px')
      await expect(card.locator('.study-option-icon')).toHaveCSS('height', '140px')
      await expect(action).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await card.locator('.study-option-icon').hover()
      await expect(action).toHaveCSS('background-color', color)
      await expect(action).toHaveCSS('color', 'rgb(255, 255, 255)')
      await expect(card).toHaveCSS('box-shadow', cardShadow)
      await expect(card).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -4)')
      if (index === 0) await page.screenshot({path:'../output/playwright/study-card-hover.png', animations:'disabled'})
    }
    await expect(groups.nth(1).locator('.study-option-icon svg').first()).toHaveCSS('height', '100px')
    await expect(groups.first().locator('h3').first()).toHaveCSS('font-size', '24px')
    expect(await page.evaluate(async () => (await document.fonts.load('27px Newsreader', 'çalışması')).length)).toBeGreaterThan(0)
    await trigger.click()
    await expect(menu.locator('[aria-current="true"]')).toContainText('İngilizce')
    for (const [name, code] of [['İngilizce','EN'], ['İtalyanca','IT'], ['Almanca','DE'], ['İspanyolca','ES']]) {
      await expect(menu.getByRole('link', {name:new RegExp(name)}).locator('.notebook-switcher-code')).toHaveText(code)
    }
    await expect(menu.locator('.notebook-switcher-actions > *')).toHaveText(['Yeni defter', 'Tüm defterler'])
    await page.screenshot({path:'../output/playwright/study-audit-menu-desktop.png', animations:'disabled'})
    await groups.nth(1).getByRole('heading', {level:2}).click()
    await expect(menu).toBeHidden()
    const cards = page.locator('.study-option')
    await cards.first().focus()
    await page.keyboard.press('Tab')
    await expect(cards.nth(1)).toBeFocused()
    await expect(cards.nth(1)).toHaveCSS('outline-style', 'solid')
    await expect(cards.nth(1)).toHaveCSS('outline-width', '2px')
    await expect(cards.nth(1)).toHaveCSS('box-shadow', cardShadow)
    await expect(cards.nth(1)).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -4)')
    await page.emulateMedia({reducedMotion:'reduce'})
    await expect(cards.nth(1)).toHaveCSS('transform', 'none')
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.mouse.move(1, 1)
    await cards.nth(1).blur()
    await page.screenshot({path:'../output/playwright/study-audit-desktop.png', fullPage:true, animations:'disabled'})

    await page.setViewportSize({width:390, height:850})
    await expect(page.locator('.masthead-actions .ui-language-trigger')).toBeHidden()
    await expect(nav.locator('.desk-nav-icon')).toHaveCount(5)
    await expect(nav.locator('.desk-nav-indicator')).toHaveCSS('background-color', 'rgb(232, 238, 233)')
    const cardBounds = (await cards.first().boundingBox())!
    expect(Math.abs(cardBounds.x - 20)).toBeLessThanOrEqual(1)
    expect((await cards.first().locator('.study-option-icon').boundingBox())!.width).toBeCloseTo(108, 0)
    const cardTitle = cards.first().getByRole('heading', {level:3})
    expect(await cardTitle.evaluate(element => element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight))).toBeCloseTo(1, 1)
    await expect(cards.first().locator('.study-option-arrow')).toHaveCSS('width', '34px')
    await expect(cards.first().locator('.study-option-arrow')).toHaveCSS('height', '34px')
    await expect(cards.first().locator('.study-option-arrow span')).toBeHidden()
    await expect(cards.nth(1).locator('.study-option-icon svg')).toHaveCSS('width', '96px')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.screenshot({path:'../output/playwright/study-audit-mobile.png', animations:'disabled'})
    await trigger.click()
    await expect(menu).toBeVisible()
    const panel = (await menu.boundingBox())!
    const header = (await page.locator('.notebook-header').boundingBox())!
    expect(Math.abs(panel.x - 20)).toBeLessThanOrEqual(1)
    expect(Math.abs(header.x + header.width - panel.x - panel.width - 20)).toBeLessThanOrEqual(1)
    const backdrop = page.locator('.notebook-switcher-backdrop')
    await expect(backdrop).toBeVisible()
    await page.screenshot({path:'../output/playwright/study-audit-menu-mobile.png', animations:'disabled'})
    await backdrop.click({position:{x:12,y:800}})
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
    await page.getByRole('link', {name:'Ayarlar', exact:true}).click()
    await page.locator('.settings-language .ui-language-trigger').click()
    await page.getByRole('button', {name:'English', exact:true}).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByRole('button', {name:'Back', exact:true}).click()
    await expect(page).toHaveURL(english + '/study')
    await expect(nav.getByRole('link', {name:'Study', exact:true})).toHaveAttribute('aria-current', 'page')

    const touchContext = await browser.newContext({hasTouch:true, isMobile:true, viewport:{width:390,height:850}})
    try {
      const touchPage = await touchContext.newPage()
      await touchPage.goto(page.url())
      const touchCard = touchPage.getByRole('link', {name:'Vocabulary practice', exact:true})
      await expect(touchCard).toBeVisible()
      expect(await touchPage.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true)
      const {x, y} = (await touchCard.locator('.study-option-icon').boundingBox())!
      const point = {x:x+30,y:y+30}
      expect(await touchPage.evaluate(({x,y}) => document.elementFromPoint(x,y)?.closest('.study-option')?.getAttribute('href'), point))
        .toBe(english + '/study/vocabulary')
      const cdp = await touchContext.newCDPSession(touchPage)
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[point]})
      await expect(touchCard).toHaveCSS('transform', 'matrix(0.98, 0, 0, 0.98, 0, 0)')
      await expect(touchCard).toHaveCSS('box-shadow', 'none')
      await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
      await expect(touchPage).toHaveURL(new URL(english + '/study/vocabulary', page.url()).href)
    } finally {
      await touchContext.close()
    }
  } finally {
    for (const id of temporaryCourses) expect((await request.delete(backend + `/languages/${id}`)).ok()).toBeTruthy()
  }
})
