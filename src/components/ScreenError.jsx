import { Component } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import controls from '../styles/controls.module.css'
import EmptyState from './EmptyState.jsx'

// React only catches render errors in a class component (an "error
// boundary"); there is no hook for it. The usual case here: a lazily loaded
// screen file cannot be fetched (offline before the service worker had it,
// or an old file removed by a new deployment). Reloading fixes both.
export default class ScreenError extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // A new address (resetKey) gives the screen another chance.
  componentDidUpdate(previousProps) {
    if (this.state.failed && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false })
    }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <EmptyState
        icon={TriangleAlert}
        title="This screen couldn't load."
        action={
          <button type="button" className={controls.primary} onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" size={18} />
            Reload
          </button>
        }
      >
        Check the connection, then reload. Your reports are safe on this device.
      </EmptyState>
    )
  }
}
