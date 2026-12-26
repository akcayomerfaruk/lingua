import { NotebookMessage, type MessageArt } from './NotebookMessage'

/** The calm page shown while a text, a sound or a lesson is being prepared. */
export function Preparing({ title, text, art }: { title?: string; text: string; art: MessageArt }) {
  return (
    <div className="preparing">
      <NotebookMessage art={art} role="status" busy title={title} text={text}>
        <span className="preparing-bar" aria-hidden="true" />
      </NotebookMessage>
    </div>
  )
}
