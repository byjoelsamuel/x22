import { Component, type ReactNode } from 'react'

/** If a screen breaks, say so and offer a way out instead of leaving the app blank. */
export default class CrashScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="login" role="alert">
        <h1 className="dot">x22</h1>
        <p className="login-lead">Something went wrong on this screen.</p>
        <p className="muted small mono login-lead">{this.state.error.message}</p>
        <button className="pill pill-solid" onClick={() => window.location.reload()}>
          Reload
        </button>
      </main>
    )
  }
}
