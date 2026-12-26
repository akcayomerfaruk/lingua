import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PracticeMode } from '../api/practice'
import '../practice-book.css'
import { ChoiceCards } from './ChoiceCards'
import { Modal } from './Modal'

/**
 * Writing, chat, speaking and the sound practices are the same open notebook. While working, the
 * left page says what it is about and the right one is for the work; in a review the learner's own
 * text is on the left and the notes about it on the right.
 */
export function PracticeBook({
  label,
  className = '',
  head,
  side,
  sideActions,
  work,
  reviewing = false,
  text,
  review,
}: {
  /** Names the right page. */
  label: string
  className?: string
  head: ReactNode
  side?: ReactNode
  sideActions?: ReactNode
  work: ReactNode
  reviewing?: boolean
  text?: ReactNode
  review?: ReactNode
}) {
  return (
    <div className={`open-book practice-book${reviewing ? ' is-even' : ''}`}>
      <section className={`book-side${reviewing ? ' is-plain' : ''}`}>
        {/* Hidden rather than removed: a live conversation keeps its controls. */}
        <div className="book-fixed" hidden={reviewing}>
          {head}
          {side}
          {sideActions && <div className="book-actions">{sideActions}</div>}
        </div>
        {reviewing && (
          <div className="book-follow">
            {head}
            {text}
          </div>
        )}
      </section>
      <section className={`book-page ${className}`} aria-label={label}>
        {reviewing ? review : work}
      </section>
    </div>
  )
}

export function PracticeHead({
  mode,
  title,
  lang,
  level,
  focus,
  active,
  words = [],
}: {
  mode: PracticeMode
  title: string
  lang?: string
  level?: string | null
  focus?: string
  active: boolean
  words?: string[]
}) {
  const { t } = useTranslation()
  return (
    <header className="practice-head">
      <p className="book-kicker">
        <span>{t(`studio.modes.${mode}`)}</span>
        {level && <span>{level}</span>}
        {focus && <span>{focus}</span>}
        <span>{t(active ? 'studio.active' : 'studio.completed')}</span>
      </p>
      <h1 className="session-title" lang={lang} dir="auto">
        {title}
      </h1>
      {words.length > 0 && (
        <ul className="practice-words" lang={lang}>
          {words.map((word, index) => (
            <li key={index}>{word}</li>
          ))}
        </ul>
      )}
    </header>
  )
}

/** Below the notebook: how it was made, and the way on to another practice. */
export function PracticeFoot({ children, action }: { children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="practice-foot">
      <div>{children}</div>
      {action}
    </div>
  )
}

const CARRY_ICONS = { writing: 'writing', chat: 'chat', speaking: 'microphone' } as const

/** Takes the text of this practice along to one of two others. */
export function PracticeCarry<T extends 'writing' | 'chat' | 'speaking'>({
  modes,
  hint,
  disabled,
  onCarry,
}: {
  modes: readonly [T, T]
  hint?: string
  disabled: boolean
  onCarry: (mode: T) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState(modes[0])
  return (
    <>
      <button
        type="button"
        className="btn-ghost practice-carry"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {t('studio.carry')}
      </button>
      {open && (
        <Modal
          title={t('studio.carryQuestion')}
          onClose={() => setOpen(false)}
          maxWidth="max-w-lg"
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setOpen(false)
                  onCarry(mode)
                }}
              >
                {t(`studio.start.${mode}`)}
              </button>
            </>
          }
        >
          <div className="dialog-stack">
            {hint && <p>{hint}</p>}
            <ChoiceCards
              label={t('studio.carryQuestion')}
              value={mode}
              onChange={setMode}
              choices={modes.map((value) => ({
                value,
                icon: CARRY_ICONS[value],
                title: t(`studio.modes.${value}`),
                hint: t(`studio.carryHints.${value}`),
              }))}
            />
          </div>
        </Modal>
      )}
    </>
  )
}
