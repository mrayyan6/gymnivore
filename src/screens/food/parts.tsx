import { useCallback, useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { askAi } from '@/ai/client'
import type { AiInput, AiReply, Task } from '@/ai/contract'
import { StuckError } from '@/lib/db'
import { Button, cx } from '@/ui/kit'
import { InputError, whole } from './logic'

/** A row of buttons where one is chosen. null means none of them fits. */
export function Choices<T extends string>({ label, options, value, oneRow = false, onChange }: { label: string; options: { id: T; label: string }[]; value: T | null; oneRow?: boolean; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className={cx('grid auto-cols-fr gap-2', oneRow ? 'grid-flow-col' : options.length === 4 ? 'grid-cols-2' : 'grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))]')}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={cx('min-h-11 rounded-2xl border px-2 font-medium', o.id === value ? 'border-main bg-main text-on-main' : 'border-line bg-bg text-ink')}>{o.label}</button>
      ))}
    </div>
  )
}

/** "72 g carbs, 20 g fat". Empty when neither is known. */
export const macroText = (carbs?: number | null, fat?: number | null) => [carbs != null && `${whole(carbs)} g carbs`, fat != null && `${whole(fat)} g fat`].filter(Boolean).join(', ')
/** Calories and protein, with carbs and fat small below them */
export const Amounts = ({ kcal, protein, carbs, fat, big = false }: { kcal: number | null; protein: number | null; carbs?: number | null; fat?: number | null; big?: boolean }) => (
  <span className={cx('font-num font-semibold tabular-nums', big ? 'text-3xl' : 'text-xl')}>
    {kcal === null ? <span className="text-soft">No calories yet</span> : <>{whole(kcal)} <span className="text-base font-normal text-soft">kcal</span></>}
    {' '}{protein !== null && <span className="ml-2">{whole(protein)} <span className="text-base font-normal text-soft">g protein</span></span>}
    {macroText(carbs, fat) && <span className="block font-sans text-xs font-normal text-soft">{macroText(carbs, fat)}</span>}
  </span>
)

/** Each call makes every earlier one out of date, and so does closing the screen. */
export function useLatest() {
  const turn = useRef(0)
  useEffect(() => () => { turn.current += 1 }, [])
  return useCallback(() => { const mine = (turn.current += 1); return () => mine === turn.current }, [])
}

/** Asks the AI one thing at a time. The answer is null when the user cancelled, closed or asked again. */
export function useAi<T extends Task>(task: T) {
  const next = useLatest()
  const [busy, setBusy] = useState(false)
  const cancel = useCallback(() => { next(); setBusy(false) }, [next])
  const ask = useCallback(async (input: AiInput<T>): Promise<AiReply<T> | null> => {
    const current = next(); setBusy(true)
    const reply = await askAi(task, input).catch((): AiReply<T> => ({ ok: false, error: 'The AI did not answer. Try again.' }))
    if (!current()) return null
    setBusy(false)
    return reply
  }, [next, task])
  return { busy, ask, cancel }
}
export const AiBusy = ({ text, onCancel }: { text: string; onCancel: () => void }) => (
  <div className="space-y-3">
    <div role="status" className="flex items-center gap-3 rounded-2xl border border-line bg-sunk px-3 py-3"><LoaderCircle aria-hidden size={20} className="shrink-0 animate-spin text-accent" /><span>{text} This can take up to a minute.</span></div>
    <Button className="w-full" onClick={onCancel}>Cancel</Button>
  </div>
)

/** Runs a save once at a time and turns a failure into a message. */
export function useSave() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const run = useCallback(async (work: () => Promise<unknown>) => {
    if (running.current) return
    running.current = true; setBusy(true); setError('')
    try { await work() }
    catch (e) { setError(e instanceof InputError || e instanceof StuckError ? e.message : 'That did not save. Try again.') }
    finally { running.current = false; setBusy(false) }
  }, [])
  return { error, busy, run }
}

interface Offer { text: string; undo: () => Promise<unknown> }
const SHOWN_FOR = 8000
export function useUndo() {
  const [offer, setOffer] = useState<Offer | null>(null)
  useEffect(() => { if (!offer) return; const t = setTimeout(() => setOffer(null), SHOWN_FOR); return () => clearTimeout(t) }, [offer])
  return { offer, show: setOffer }
}
export function UndoBar({ undo: { offer, show }, floating = false }: { undo: ReturnType<typeof useUndo>; floating?: boolean }) {
  const { error, busy, run } = useSave()
  return (
    <div role="status" className={cx(floating && 'fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md md:bottom-6')}>
      {offer && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink py-1 pr-1 pl-4 text-bg">
          <span className="min-w-0 break-words">{error || offer.text}</span>
          <button type="button" disabled={busy} className="min-h-11 shrink-0 rounded-2xl px-4 font-semibold underline" onClick={() => void run(async () => { await offer.undo(); show(null) })}>Undo</button>
        </div>
      )}
    </div>
  )
}

export const FormButtons = ({ label, busy, onCancel }: { label: string; busy: boolean; onCancel: () => void }) => (
  <div className="flex gap-2"><Button onClick={onCancel}>Cancel</Button><Button look="main" type="submit" disabled={busy} className="flex-1">{label}</Button></div>
)
