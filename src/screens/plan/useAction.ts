import { useCallback, useState } from 'react'

/** Runs a save, blocks double taps while it runs, and keeps a message to show if it fails. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = useCallback(async (work: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try { await work(); return true }
    catch { setError('That could not be saved on this device. Try again.'); return false }
    finally { setBusy(false) }
  }, [])
  return { busy, error, run }
}
