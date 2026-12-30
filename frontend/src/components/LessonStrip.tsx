import type { ReactNode } from 'react'
import { NavigationIcon } from './NavigationIcon'

/** Two words nobody can read, written over and over while something is prepared. */
const WRITING =
  'M2 25c2 -9 6 -11 6 -2 q0 3 3 1c7 -8 8 -21 4 -21 c-4 0 -4 20 0 21 q2 0 4 -2c2 -9 6 -11 6 -2 q0 3 3 1' +
  'c2 -9 6 -11 6 -2 q0 3 3 1M52 25c2 -9 6 -11 6 -2 q0 3 3 1c1 -9 7 -10 7 -3 c0 8 -3 14 -6 13' +
  ' c-3 -1 2 -9 9 -11c2 -9 6 -11 6 -2 q0 3 3 1'

/** Where the lesson stands, in one line with what can be done about it. */
export function LessonStrip({
  tone,
  title,
  text,
  children,
}: {
  tone: 'writing' | 'ready' | 'failed'
  title: string
  text?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className={`lesson-strip is-${tone}`}>
      {tone === 'writing' ? (
        <svg className="lesson-strip-writing" viewBox="0 0 96 36" fill="none" aria-hidden="true">
          <path pathLength="100" d={WRITING} />
        </svg>
      ) : (
        <span className="lesson-strip-mark" aria-hidden="true">
          <NavigationIcon name={tone === 'ready' ? 'check' : 'info'} />
        </span>
      )}
      <p role={tone === 'failed' ? 'alert' : 'status'}>
        <strong>{title}</strong>
        {text && <span>{text}</span>}
      </p>
      {children}
    </div>
  )
}
