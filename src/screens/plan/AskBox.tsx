import type { ReactNode } from 'react'
import { Button, Notice } from '@/ui/kit'
import { TextArea } from './controls'

interface Props {
  label: string; hint: string; placeholder: string; max: number; value: string; onChange: (text: string) => void
  busy: boolean; error: string; onAsk: () => void
  /** What to do without the AI. Shown when it fails. */
  byHand: ReactNode
}
/** A text box for the AI, with its waiting and error messages. */
export function AskBox({ label, hint, placeholder, max, value, onChange, busy, error, onAsk, byHand }: Props) {
  return (
    <div className="grid gap-3">
      <TextArea label={label} hint={hint} placeholder={placeholder} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
      <Button className="w-full" disabled={busy || !value.trim()} onClick={onAsk}>{busy ? 'Asking the AI' : 'Ask the AI'}</Button>
      <p role="status" className={busy ? 'text-soft' : 'sr-only'}>{busy && 'Waiting for an answer. This can take up to a minute.'}</p>
      {error && <><Notice tone="bad">{error}</Notice>{byHand}</>}
    </div>
  )
}

export const AiReply = ({ text }: { text: string }) => (
  <div role="status" className="rounded-2xl border border-line bg-sunk px-3 py-2">
    <p className="text-sm text-soft">AI suggestion</p>
    <p className="whitespace-pre-line break-words">{text}</p>
  </div>
)
