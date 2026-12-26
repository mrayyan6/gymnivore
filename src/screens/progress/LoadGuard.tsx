import { Component, type ReactNode } from 'react'
import { Button, Notice } from '@/ui/kit'

/** Shows a way out when the data on this device cannot be read. */
export class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="space-y-3"><Notice tone="bad">Your progress could not be read on this device. Nothing was deleted.</Notice><Button onClick={() => location.reload()}>Reload the app</Button></div>
  }
}
