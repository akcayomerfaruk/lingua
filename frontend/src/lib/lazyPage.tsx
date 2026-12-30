import { lazy, useState, type ComponentType } from 'react'

/**
 * A page in a file of its own. Once that file is there, `preload` included, the page is shown at once
 * instead of going through the loading state first.
 */
export function lazyPage<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let loaded: ComponentType<Props> | undefined
  let request: Promise<ComponentType<Props>> | undefined
  const fetchPage = () =>
    (request ??= load().then(
      (page) => (loaded = page),
      (error) => {
        // The next visit tries again.
        request = undefined
        throw error
      },
    ))
  const Lazy = lazy(async () => ({
    default: (await fetchPage().catch(reloadOnce)) as ComponentType<object>,
  })) as unknown as ComponentType<Props>

  function Page(props: Props) {
    // Chosen once: a page on screen must not be replaced by another component.
    const [Shown] = useState<ComponentType<Props>>(() => loaded ?? Lazy)
    return <Shown {...props} />
  }
  return Object.assign(Page, { preload: fetchPage })
}

/** A tab left open while the app was built again asks for files that are gone; the new version has them. */
export function reloadOnce(error: unknown): Promise<never> {
  const key = 'vocafolio.reloadedAt'
  if (import.meta.env.DEV || Date.now() - Number(sessionStorage.getItem(key)) < 10000) throw error
  sessionStorage.setItem(key, String(Date.now()))
  window.location.reload()
  return new Promise(() => {})
}

/** Loads the pages one after the other whenever the browser has nothing else to do. */
export function preloadPages(pages: { preload: () => Promise<unknown> }[]) {
  const [next, ...rest] = pages
  if (!next) return
  const run = () => {
    // Without a connection the page is loaded when it is opened, as before.
    next.preload().then(
      () => preloadPages(rest),
      () => {},
    )
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 500)
}
