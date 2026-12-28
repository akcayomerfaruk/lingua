import { persistScrollPositions, rememberScrollPosition } from './scrollHistory'

// Ephemeral view state only. Course identity and progress remain in the API.
export const libraryView = { search: '' }
type Snapshot = { node: HTMLElement; rect: DOMRect }
const covers = new Map<string, Snapshot>()
/** The screen left last; a whole page is large, and only the one just left is ever shown again. */
let lastScreen: { key: string; snapshot: Snapshot } | undefined

export function copySurface(element: HTMLElement): Snapshot {
  const node = element.cloneNode(true) as HTMLElement
  node.removeAttribute('id')
  node.querySelectorAll('[id]').forEach((child) => child.removeAttribute('id'))
  node.inert = true
  node.setAttribute('aria-hidden', 'true')
  return { node, rect: element.getBoundingClientRect() }
}

export function captureNotebookScreen(
  key: string,
  pathname: string,
  search: string,
  destination: string,
) {
  rememberScrollPosition(key, pathname + search)
  persistScrollPositions()
  const from = pathname.replace(/\/$/, '')
  const to = destination.replace(/\/$/, '')
  if (!(
    (from === '/languages' && to.startsWith('/languages/')) ||
    (to === '/languages' && from.startsWith('/languages/'))
  ))
    return
  const main = document.getElementById('main-content')
  if (!main) return
  const snapshot = copySurface(main.closest<HTMLElement>('.notebook-app') ?? main)
  // Preserve the whole outgoing screen, including its header and footer.
  // An interrupted transition may have temporarily hidden that screen.
  snapshot.node.style.opacity = ''
  lastScreen = { key, snapshot }
  if (from === '/languages') {
    main.querySelectorAll<HTMLElement>('[data-notebook-slug]').forEach((card) => {
      rememberCover(card.dataset.notebookSlug!, card)
    })
  }
}

export function rememberCover(slug: string, element?: HTMLElement) {
  if (element) {
    covers.delete(slug)
    covers.set(slug, copySurface(element))
    if (covers.size > 64) covers.delete(covers.keys().next().value!)
  }
}

export function savedCover(slug: string) {
  return covers.get(slug)
}
export function savedScreen(key: string) {
  return lastScreen?.key === key ? lastScreen.snapshot : undefined
}

type Box = { left: number; top: number; width: number; height: number }

/** Decorative, cancellable layer. Runs only AFTER the router accepts navigation. */
export function animateNotebook({
  opening,
  slug,
  face,
  card,
  previous,
  done,
}: {
  opening: boolean
  slug: string
  face: HTMLElement
  card: Box
  previous?: Snapshot
  done: () => void
}) {
  const animations: Animation[] = []
  const stage = document.createElement('div')
  stage.className = 'book-transition notebook-app'
  stage.setAttribute('aria-hidden', 'true')
  stage.dataset.direction = opening ? 'open' : 'close'
  const veil = document.createElement('div')
  veil.className = 'book-transition-veil'
  stage.append(veil)

  const oldScreen = previous?.node.cloneNode(true) as HTMLElement | undefined
  if (oldScreen && previous) {
    // The lifted cover owns this notebook's appearance during the transition.
    // Preserve its grid slot, but remove its duplicate from the fading backdrop.
    if (opening)
      oldScreen.querySelectorAll<HTMLElement>('[data-notebook-slug]').forEach((notebook) => {
        if (notebook.dataset.notebookSlug === slug) notebook.style.visibility = 'hidden'
      })
    Object.assign(oldScreen.style, {
      position: 'absolute',
      left: `${previous.rect.left}px`,
      top: `${previous.rect.top}px`,
      width: `${previous.rect.width}px`,
      maxWidth: 'none',
      margin: '0',
    })
    stage.append(oldScreen)
  }

  // Keep the cover's proportions; leave room for both halves of the open book.
  const ratio = card.height / card.width
  const width = Math.min(card.width, 310, innerWidth * 0.43, (innerHeight * 0.64) / ratio)
  const height = width * ratio
  const center: Box = {
    left: (innerWidth - width) / 2,
    top: Math.max(95, (innerHeight - height) / 2),
    width,
    height,
  }
  const spread: Box = { ...center, left: innerWidth / 2 }
  const book = document.createElement('div')
  book.className = 'book-motion'
  Object.assign(book.style, { width: `${width}px`, height: `${height}px` })
  const paper = document.createElement('div')
  paper.className = 'book-paper'
  paper.style.setProperty('--notebook-depth-scale', String(width / card.width))
  const glow = document.createElement('div')
  glow.className = 'book-aura'
  const front = document.createElement('div')
  front.className = 'book-front'
  front.dataset.color = face.dataset.color
  Object.assign(face.style, {
    width: `${card.width}px`,
    height: `${card.height}px`,
    margin: '0',
    transformOrigin: '0 0',
    transform: `scale(${width / card.width})`,
    transition: 'none',
  })
  front.append(face)
  book.append(glow, paper, front)
  stage.append(book)
  document.body.append(stage)
  const app = document.querySelector<HTMLElement>('.notebook-app')!
  const wasInert = app.inert
  app.inert = true
  const priorOpacity = app.style.opacity
  app.style.opacity = '0'
  const closedPageShadow = getComputedStyle(paper).boxShadow
  const openPageShadow = '0 12px 30px #29332f12'
  let stopped = false
  const transform = (box: Box) =>
    `translate(${box.left}px, ${box.top}px) scale(${box.width / width}, ${box.height / height})`
  const play = (node: HTMLElement, frames: Keyframe[], duration: number) => {
    const animation = node.animate(frames, {
      duration,
      easing: 'cubic-bezier(.4,0,.2,1)',
      fill: 'forwards',
    })
    animations.push(animation)
    return animation.finished
  }
  const cleanup = () => {
    if (stopped) return
    stopped = true
    animations.forEach((animation) => animation.cancel())
    stage.remove()
    app.inert = wasInert
    app.style.opacity = priorOpacity
    window.removeEventListener('resize', cleanup)
    done()
  }
  window.addEventListener('resize', cleanup, { once: true })
  void (async () => {
    if (opening) {
      await Promise.all([
        oldScreen ? play(oldScreen, [{ opacity: 1 }, { opacity: 0 }], 400) : Promise.resolve(),
        play(book, [{ transform: transform(card) }, { transform: transform(center) }], 500),
      ])
      await Promise.all([
        play(
          front,
          [
            { transform: 'perspective(1200px) rotateY(0deg)' },
            { transform: 'perspective(1200px) rotateY(-155deg)' },
          ],
          850,
        ),
        play(book, [{ transform: transform(center) }, { transform: transform(spread) }], 850),
        play(paper, [{ boxShadow: closedPageShadow }, { boxShadow: openPageShadow }], 850),
        play(book, [{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], 1100),
        play(glow, [{ opacity: 0 }, { opacity: 0.7, offset: 0.45 }, { opacity: 0 }], 1100),
        play(veil, [{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], 1100),
        play(app, [{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }], 1100),
      ])
    } else {
      front.style.transform = 'perspective(1200px) rotateY(-155deg)'
      paper.style.boxShadow = openPageShadow
      book.style.transform = transform(spread)
      veil.style.opacity = '0'
      await Promise.all([
        oldScreen ? play(oldScreen, [{ opacity: 1 }, { opacity: 0 }], 650) : Promise.resolve(),
        play(veil, [{ opacity: 0 }, { opacity: 1 }], 650),
        play(book, [{ opacity: 0 }, { opacity: 1 }], 650),
        play(glow, [{ opacity: 0 }, { opacity: 0.5, offset: 0.5 }, { opacity: 0 }], 650),
      ])
      await Promise.all([
        play(
          front,
          [
            { transform: 'perspective(1200px) rotateY(-155deg)' },
            { transform: 'perspective(1200px) rotateY(0deg)' },
          ],
          600,
        ),
        play(book, [{ transform: transform(spread) }, { transform: transform(center) }], 600),
        play(paper, [{ boxShadow: openPageShadow }, { boxShadow: closedPageShadow }], 600),
      ])
      await play(book, [{ transform: transform(center) }, { transform: transform(card) }], 400)
    }
    app.style.opacity = priorOpacity
    await play(stage, [{ opacity: 1 }, { opacity: 0 }], 100)
  })()
    .catch(() => {
      /* Cancellation on navigation/resize is expected. */
    })
    .finally(cleanup)
  return cleanup
}
