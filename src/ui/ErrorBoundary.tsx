import { Component, type ReactNode } from 'react'
import { Button, Notice } from './kit'

/** One broken screen must not take the whole app down. Saved data is not touched. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown) { console.error(error) }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
        <Notice tone="bad">This screen could not be shown. Your saved data is safe.</Notice>
        <Button look="main" onClick={() => location.reload()}>Reload the app</Button>
      </main>
    )
  }
}
