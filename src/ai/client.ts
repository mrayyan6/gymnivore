import type { AiInput, AiReply, Task } from './contract'
import { DEMO } from '@/lib/account'
import { supabase } from '@/lib/supabase'

const OFFLINE = 'The AI needs internet. You can still enter it by hand.'
/** Asks the server. Never throws: every failure comes back as a sentence to show. */
export async function askAi<T extends Task>(task: T, input: AiInput<T>): Promise<AiReply<T>> {
  if ((import.meta.env.DEV || import.meta.env.MODE === 'demo') && DEMO) { const { demoAnswer } = await import('./demo'); return demoAnswer(task) }
  if (!navigator.onLine) return { ok: false, error: OFFLINE }
  const { data } = await supabase.auth.getSession()
  if (!data.session) return { ok: false, error: 'Sign in again to use the AI.' }
  try {
    const res = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ task, input }), signal: AbortSignal.timeout(58_000) })
    const reply = (await res.json()) as AiReply<T>
    return typeof reply?.ok === 'boolean' ? reply : { ok: false, error: 'The AI gave no answer. Try again.' }
  } catch (e) {
    return { ok: false, error: e instanceof DOMException && e.name === 'TimeoutError' ? 'The AI took too long. Try again.' : OFFLINE }
  }
}
