import { MessageBook, type MessageArt } from './NotebookMessage'

/** Handwriting nobody can read: `m` is a low hump, `l` a tall loop, `g` one below the line. */
const LETTERS = {
  m: 'c2 -9 6 -11 6 -2 q0 3 3 1',
  l: 'c7 -8 8 -21 4 -21 c-4 0 -4 20 0 21 q2 0 4 -2',
  g: 'c1 -9 7 -10 7 -3 c0 8 -3 14 -6 13 c-3 -1 2 -9 9 -11',
} as const
const LINES = ['mlmm mmgm lmm mmlmgm', 'mm lmmgm mmml mlm mm', 'gmmlm mm mlmm'].map((line) => {
  let x = 2
  return line
    .split(' ')
    .map((word) => {
      const path = `M${x} 25${[...word].map((letter) => LETTERS[letter as keyof typeof LETTERS]).join('')}`
      x += word.length * 9.5 + 9
      return path
    })
    .join('')
})

/** The calm book shown while a text, a sound or a lesson is being prepared; its pages are those of
 *  the work that follows, and a pen is writing on the right one. */
export function Preparing({ title, text, art }: { title?: string; text: string; art: MessageArt }) {
  return (
    <div className="preparing">
      <MessageBook art={art} even={false} level="h1" role="status" busy title={title} text={text}>
        <div className="preparing-writing" aria-hidden="true">
          {LINES.map((path) => (
            <div key={path}>
              <svg viewBox="0 0 220 27">
                <path d={path} />
              </svg>
              <svg viewBox="0 0 24 24" className="preparing-pen">
                <path d="M1 23 3.5 15.5 17 2a2.8 2.8 0 0 1 4 0l1 1a2.8 2.8 0 0 1 0 4L8.5 20.5Z" />
              </svg>
            </div>
          ))}
        </div>
      </MessageBook>
    </div>
  )
}
