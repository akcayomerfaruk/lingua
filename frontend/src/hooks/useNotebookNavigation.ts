import { visibleTop } from '../lib/menuPlacement'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLanguages } from './useLanguages'
import { courseSlug } from '../lib/courseSlug'
import { langName } from '../lib/langName'
import { animateNotebook, copySurface, savedCover, savedScreen } from '../lib/notebookTransition'
import {
  persistScrollPositions,
  rememberScrollPosition,
  savedScrollPosition,
} from '../lib/scrollHistory'

const notebookSlug = (path: string) => /^\/languages\/([^/]+)/.exec(path)?.[1]
function lessonTarget(path: string, search: string) {
  if (!/\/study\/(vocabulary|topics)\/?$/.test(path)) return ''
  const params = new URLSearchParams(search)
  return ['word', 'topic', 'lesson']
    .map((key) => (Number(params.get(key)) > 0 ? `${key}:${params.get(key)}` : ''))
    .join('')
}

/** Where turning a page of a list leads: its first entry, unless that is already in view. */
function listStart(state: unknown, pathname: string) {
  if (!(state as { listStart?: boolean } | null)?.listStart) return null
  return currentPageMain(pathname)?.querySelector<HTMLElement>('[data-list-start]') ?? null
}

function currentPageMain(pathname: string) {
  const main = document.getElementById('main-content')
  return main?.dataset.pagePath === pathname && main.getClientRects().length ? main : null
}

export function useNotebookNavigation(pathname: string) {
  const { key, search, state } = useLocation()
  const navigationType = useNavigationType()
  const previous = useRef({ pathname, key, search })
  const firstRender = useRef(true)
  const activeKey = useRef(key)
  const activeUrl = useRef(pathname + search)
  const restoring = useRef(false)
  const { data: courses } = useLanguages()
  const { t } = useTranslation()
  // Data updates must not restart a route transition.
  const latest = useRef({ courses, t })
  useLayoutEffect(() => {
    latest.current = { courses, t }
  }, [courses, t])

  useLayoutEffect(() => {
    const previousMode = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => {
      history.scrollRestoration = previousMode
    }
  }, [])

  useEffect(() => {
    const scroll = () => {
      if (!restoring.current) rememberScrollPosition(activeKey.current, activeUrl.current)
    }
    const persist = () => {
      scroll()
      persistScrollPositions()
    }
    window.addEventListener('scroll', scroll, { passive: true })
    window.addEventListener('pagehide', persist)
    return () => {
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('pagehide', persist)
    }
  }, [])

  useLayoutEffect(() => {
    const from = previous.current.pathname.replace(/\/$/, '')
    const to = pathname.replace(/\/$/, '')
    const priorScreen = savedScreen(previous.current.key)
    const initial = firstRender.current
    firstRender.current = false
    const queryOnly = from === to && previous.current.search !== search
    const enteringLesson =
      !!lessonTarget(to, search) &&
      (initial ||
        navigationType === 'POP' ||
        from !== to ||
        lessonTarget(from, previous.current.search) !== lessonTarget(to, search))
    const restoreKey = (state as { studyScrollKey?: unknown } | null)?.studyScrollKey
    const pickerPosition =
      typeof restoreKey === 'string'
        ? savedScrollPosition(restoreKey, pathname + search)
        : undefined
    const list = queryOnly && navigationType !== 'POP' ? listStart(state, pathname) : null
    const entry = !!(state as { entryStart?: boolean } | null)?.entryStart
    previous.current = { pathname, key, search }
    activeKey.current = key
    activeUrl.current = pathname + search
    const target = enteringLesson
      ? { x: 0, y: 0 }
      : (pickerPosition ??
        (navigationType === 'POP'
          ? (savedScrollPosition(key, pathname + search) ?? { x: 0, y: 0 })
          : list
            ? {
                x: window.scrollX,
                y: Math.max(
                  0,
                  Math.min(
                    window.scrollY,
                    window.scrollY + list.getBoundingClientRect().top - visibleTop() - 24,
                  ),
                ),
              }
            : queryOnly && !entry
              ? { x: window.scrollX, y: window.scrollY }
              : { x: 0, y: 0 }))
    list?.focus({ preventScroll: true })
    const opening = !initial && from === '/languages' && !!notebookSlug(to)
    const creating = to === '/languages' && new URLSearchParams(search).get('create') === '1'
    const closing = !initial && !!notebookSlug(from) && to === '/languages' && !creating
    const slug = notebookSlug(opening ? to : from)
    const initialFocus = document.activeElement
    restoring.current = true
    if (currentPageMain(pathname))
      window.scrollTo({ left: target.x, top: target.y, behavior: 'instant' })
    let frame = 0
    let cancel: (() => void) | undefined
    let disposed = false
    let interrupted = false
    const started = performance.now()
    const interrupt = (event: Event) => {
      if (
        event instanceof KeyboardEvent &&
        !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)
      )
        return
      interrupted = true
    }
    window.addEventListener('wheel', interrupt, { passive: true })
    window.addEventListener('touchstart', interrupt, { passive: true })
    window.addEventListener('keydown', interrupt)
    const focus = (main: HTMLElement) => {
      if (disposed || initial || creating || (from === to && !enteringLesson)) return
      // A lazy route can finish after the user has already operated a control in the header.
      const focused = document.activeElement
      if (
        focused?.closest('.notebook-switcher') ||
        // Taking the focus would close a menu opened while the page was loading.
        focused?.closest('.account-menu')?.querySelector('[aria-expanded="true"]') ||
        (focused !== initialFocus && focused !== document.body)
      )
        return
      const target =
        closing && slug
          ? [...document.querySelectorAll<HTMLElement>('[data-notebook-slug]')]
              .find((card) => card.dataset.notebookSlug === slug)
              ?.querySelector<HTMLElement>('.desk-cover-open')
          : main
      ;(target ?? main).focus({ preventScroll: true })
    }
    const ready = () => {
      if (disposed) return
      // A retained screen or Suspense fallback may still occupy the main slot.
      const main = currentPageMain(pathname)
      if (!main) {
        if (performance.now() - started < 5000) frame = requestAnimationFrame(ready)
        else restoring.current = false
        return
      }
      const libraryReady = main.querySelector('[data-library-ready]')
      const workspaceReady = main.querySelector('[data-notebook-ready]')
      const contentPending =
        (to === '/languages' && !libraryReady) || (!!notebookSlug(to) && !workspaceReady)
      const tooShort =
        (navigationType === 'POP' || !!pickerPosition) &&
        document.documentElement.scrollHeight - window.innerHeight < target.y - 1
      if ((contentPending || (!interrupted && tooShort)) && performance.now() - started < 5000) {
        frame = requestAnimationFrame(ready)
        return
      }
      if (!interrupted) window.scrollTo({ left: target.x, top: target.y, behavior: 'instant' })
      restoring.current = false
      rememberScrollPosition(key, pathname + search)
      if (
        !(opening || closing) ||
        !slug ||
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        (opening && !workspaceReady) ||
        (closing && !libraryReady)
      ) {
        focus(main)
        return
      }
      const course = latest.current.courses?.find((course) => courseSlug(course) === slug)
      if (!course) {
        focus(main)
        return
      }
      const card = [...document.querySelectorAll<HTMLElement>('[data-notebook-slug]')].find(
        (card) => card.dataset.notebookSlug === slug,
      )
      const stored = savedCover(slug)
      // A new notebook or direct workspace entry has no source card snapshot.
      const face = card
        ? copySurface(card).node
        : stored
          ? (stored.node.cloneNode(true) as HTMLElement)
          : document.createElement('div')
      const width = Math.min(300, innerWidth - 40)
      const fallback = new DOMRect(
        (innerWidth - width) / 2,
        Math.max(100, (innerHeight - 360) / 2),
        width,
        360,
      )
      if (!card && !stored) {
        face.className = 'desk-cover book-generated-cover'
        face.dataset.color = course.color
        const code = document.createElement('small')
        code.textContent = course.code.toUpperCase()
        const title = document.createElement('strong')
        title.textContent = langName(latest.current.t, course.code, course.name)
        const native = document.createElement('span')
        native.textContent = langName(
          latest.current.t,
          course.native_language.code,
          course.native_language.name,
        )
        face.append(code, title, native)
      }
      const cardBox = card?.getBoundingClientRect() ?? stored?.rect ?? fallback
      const visibleCardBox = cardBox.bottom < 0 || cardBox.top > innerHeight ? fallback : cardBox
      cancel = animateNotebook({
        opening,
        slug,
        face,
        card: visibleCardBox,
        previous: priorScreen,
        done: () => focus(main),
      })
    }
    frame = requestAnimationFrame(ready)
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      cancel?.()
      restoring.current = false
      window.removeEventListener('wheel', interrupt)
      window.removeEventListener('touchstart', interrupt)
      window.removeEventListener('keydown', interrupt)
    }
  }, [pathname, key, search, state, navigationType])
}
