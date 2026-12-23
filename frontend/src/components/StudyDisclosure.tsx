import type { ReactNode, Ref } from 'react'
import { NotebookChevron } from './NotebookChevron'

export function StudyDisclosure({
  id,
  open,
  label,
  onToggle,
  panelRef,
  children,
}: {
  id: string
  open: boolean
  label: string
  onToggle: () => void
  panelRef?: Ref<HTMLDivElement>
  children: ReactNode
}) {
  return (
    <section className="reading-paper study-disclosure">
      <button
        type="button"
        className="reading-question-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        {label}
        <NotebookChevron />
      </button>
      <div id={id} ref={panelRef} className="study-disclosure-panel" data-open={open} inert={!open}>
        <div>{children}</div>
      </div>
    </section>
  )
}
