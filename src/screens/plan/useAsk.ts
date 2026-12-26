import { useCallback, useEffect, useRef, useState } from 'react'
import { askAi } from '@/ai/client'
import type { AiInput, AiOutput, Task } from '@/ai/contract'

/** Asks the AI. An answer that comes after cancel, after a newer question or after the screen closed is dropped as null. */
export function useAsk<T extends Task>(task: T) {
  const turn = useRef(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cancel = useCallback(() => { turn.current++; setBusy(false); setError('') }, [])
  useEffect(() => () => { turn.current++ }, [])
  const ask = useCallback(async (input: AiInput<T>): Promise<AiOutput<T> | null> => {
    const mine = ++turn.current
    setBusy(true); setError('')
    const reply = await askAi(task, input).catch(() => ({ ok: false as const, error: 'The AI gave no answer. Try again.' }))
    if (mine !== turn.current) return null
    setBusy(false)
    if (reply.ok) return reply.data
    setError(reply.error)
    return null
  }, [task])
  return { busy, error, ask, cancel }
}
