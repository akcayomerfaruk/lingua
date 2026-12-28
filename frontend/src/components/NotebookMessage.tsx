import type { ReactNode } from 'react'
import '../notebook-message.css'

export type MessageArt =
  'words' | 'topics' | 'label' | 'search' | 'history' | 'notebook' | 'quiet' | 'error'

// Same drawing language as the cards on the study page.
function MessageDrawing({ art }: { art: MessageArt }) {
  if (art === 'words')
    return (
      <span className="study-letter-cards">
        <span>Aa</span>
      </span>
    )
  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {(art === 'topics' || art === 'notebook' || art === 'error') && (
        <>
          <rect x="16" y="5" width="32" height="42" rx="4" className="illustration-paper" />
          <rect x="16" y="5" width="6" height="42" rx="3" className="illustration-ink" />
        </>
      )}
      {art === 'topics' && (
        <>
          <path d="M38 5h7v13l-3.5-2.5L38 18V5Z" className="illustration-ink" />
          <path d="M28 20h13" />
          <path d="M28 27h14m-14 6h10m-10 6h12" opacity=".38" />
        </>
      )}
      {art === 'notebook' && (
        <>
          <path d="M28 16h13m-13 6h9" opacity=".45" />
          <circle cx="46" cy="39" r="9" className="illustration-ink" />
          <path d="M46 35v8m-4-4h8" className="illustration-light" />
        </>
      )}
      {art === 'error' && (
        <>
          <path d="M28 16h13m-13 6h9" opacity=".45" />
          <circle cx="46" cy="39" r="9" className="illustration-ink" />
          <path d="M46 34.5v5m0 3.5h.01" className="illustration-light" />
        </>
      )}
      {art === 'label' && (
        <>
          <path
            d="M14 10a4 4 0 0 1 4-4h14a4 4 0 0 1 2.8 1.2l15 15a4 4 0 0 1 0 5.6L36 41.6a4 4 0 0 1-5.6 0l-15-15A4 4 0 0 1 14 23.8V10Z"
            className="illustration-paper"
          />
          <circle cx="23" cy="15" r="3" className="illustration-ink" />
          <path d="m29 25 7 7" opacity=".45" />
          <path d="M34 21.5 40.5 28" />
        </>
      )}
      {art === 'search' && (
        <>
          <rect x="13" y="5" width="30" height="42" rx="4" className="illustration-paper" />
          <path d="M20 15h16m-16 7h9m-9 7h6" opacity=".45" />
          <circle
            cx="40"
            cy="31"
            r="8.5"
            className="illustration-paper"
            style={{ stroke: 'currentColor' }}
          />
          <path d="m46.5 37.5 6.5 6.5" strokeWidth="4" />
        </>
      )}
      {art === 'history' && (
        <>
          <rect
            x="20"
            y="4"
            width="30"
            height="38"
            rx="4"
            className="illustration-ink"
            opacity=".3"
          />
          <rect x="13" y="9" width="30" height="38" rx="4" className="illustration-paper" />
          <path d="M20 19h15" />
          <path d="M20 26h16m-16 7h10" opacity=".45" />
          <circle cx="45" cy="38" r="9" className="illustration-ink" />
          <path d="M45 33.5V38l3.5 2" className="illustration-light" />
        </>
      )}
      {art === 'quiet' && (
        <>
          <path
            d="M15 22h28v10a13 13 0 0 1-13 13h-2a13 13 0 0 1-13-13V22Z"
            className="illustration-paper"
          />
          <path d="M43 26h3a5.5 5.5 0 0 1 0 11h-4" />
          <path d="M23 15q-3-3.5 0-7m6 7q-3-3.5 0-7m6 7q-3-3.5 0-7" opacity=".6" />
          <path d="M12 48.5h34" />
        </>
      )}
    </svg>
  )
}

/** The drawing alone, in the middle of the left page. */
export function MessageArtwork({ art }: { art: MessageArt }) {
  return (
    <div className="message-artwork" data-art={art} aria-hidden="true">
      <span className="notebook-message-art">
        <MessageDrawing art={art} />
      </span>
    </div>
  )
}

export interface MessageText {
  title?: string
  text?: string
  /** `h1` where the book is the whole page. */
  level?: 'h1' | 'h2'
  /** Of the text: the title is not news. */
  role?: 'alert' | 'status'
  children?: ReactNode
}

/** What goes with the drawing, on the right page: the words and, below them, what can be done. */
export function MessageCopy({ title, text, level: Heading = 'h2', role, children }: MessageText) {
  return (
    <div className="message-copy">
      <div className="notebook-message-copy">
        {title && <Heading dir="auto">{title}</Heading>}
        {text && <p role={role}>{text}</p>}
      </div>
      {children}
    </div>
  )
}

/** A whole book with nothing in it yet: it keeps its two pages, the drawing on the left one and the
 *  words on the right one. `even` as in the book it stands for. */
export function MessageBook({
  art,
  even = true,
  busy,
  ...copy
}: MessageText & { art: MessageArt; even?: boolean; busy?: boolean }) {
  return (
    <section className={`open-book message-book${even ? ' is-even' : ''}`} aria-busy={busy}>
      <div className="book-side">
        <MessageArtwork art={art} />
      </div>
      <div className="book-page">
        <MessageCopy {...copy} />
      </div>
    </section>
  )
}

/** An empty, "nothing found" or "could not load" state outside a book, or within one of its pages
 *  (`inset`, without the card). */
export function NotebookMessage({
  art,
  title,
  text,
  level: Heading = 'h2',
  role,
  inset = false,
  busy,
  children,
}: {
  art: MessageArt
  title?: string
  text?: string
  level?: 'h2' | 'h4'
  role?: 'alert' | 'status'
  inset?: boolean
  busy?: boolean
  children?: ReactNode
}) {
  return (
    <section
      className={`notebook-message ${inset ? 'is-inset' : ''}`}
      data-art={art}
      aria-busy={busy}
    >
      <span className="notebook-message-art" aria-hidden="true">
        <MessageDrawing art={art} />
      </span>
      <div role={role} className="notebook-message-copy">
        {title && <Heading>{title}</Heading>}
        {text && <p>{text}</p>}
      </div>
      {children}
    </section>
  )
}
