import { Component, type ReactNode } from 'react'
import { useLocation, type Location } from 'react-router-dom'
import { captureNotebookScreen } from '../lib/notebookTransition'

type Props = { location: Location; children: ReactNode }

// React runs this lifecycle before replacing the outgoing DOM, including POP
// navigation. A popstate listener can run after the destination has rendered.
class OutgoingNotebookSnapshot extends Component<Props> {
  getSnapshotBeforeUpdate(previous: Props) {
    if (previous.location.key !== this.props.location.key) {
      captureNotebookScreen(
        previous.location.key,
        previous.location.pathname,
        previous.location.search,
        this.props.location.pathname,
      )
    }
    return null
  }

  componentDidUpdate() {
    /* Snapshot is consumed by the navigation layout effect. */
  }

  render() {
    return this.props.children
  }
}

export function NotebookNavigationBoundary({ children }: { children: ReactNode }) {
  const location = useLocation()
  return <OutgoingNotebookSnapshot location={location}>{children}</OutgoingNotebookSnapshot>
}
