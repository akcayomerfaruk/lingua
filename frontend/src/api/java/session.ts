/** CSRF token and session end for the Java backend; the session itself is an HttpOnly cookie. */

function cookieToken(): string | undefined {
  const entry = document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='))
  return entry && decodeURIComponent(entry.slice('XSRF-TOKEN='.length))
}

/** The server sets the cookie on this request if the browser does not have it yet. */
export async function csrfToken(renew = false): Promise<string> {
  if (renew || !cookieToken()) await fetch('/api/auth/csrf')
  return cookieToken() ?? ''
}

let sessionEnded: (() => void) | undefined

export function onSessionEnded(listener: () => void) {
  sessionEnded = listener
  return () => {if (sessionEnded === listener) sessionEnded = undefined}
}

export function reportSessionEnded() {
  sessionEnded?.()
}
