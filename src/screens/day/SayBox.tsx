import { useEffect, useRef, useState, type FormEvent } from 'react'
import { askAi } from '@/ai/client'
import { isBuiltIn } from '@/data/exercises'
import { parseSets, type Choice, type Parsed, type ParsedSet } from '@/rules/parse'
import { Button, Field, Notice } from '@/ui/kit'
import { parseInput, readAnswer } from './aiParse'
import { doneValues, isDone, needsWeight, type Entry } from './model'
import { count, setsText } from './text'

interface Props { entry: Entry; onSave: (said: Extract<Parsed, { type: 'sets' | 'skip' }>) => Promise<boolean>; onSteppers: (start?: ParsedSet[]) => void }
/** Where the AI is with the message. null means only the phone has read it. */
type Ai = { step: 'asking' } | { step: 'failed'; error: string } | { step: 'answered'; note: string } | null

/** Reads a short message, shows what it understood, and saves only after a tap. */
export function SayBox({ entry, onSave, onSteppers }: Props) {
  const [text, setText] = useState('')
  const [said, setSaid] = useState<Parsed | null>(null)
  const [ai, setAi] = useState<Ai>(null)
  /** Goes up whenever something changes, so an answer to an older question is ignored. */
  const question = useRef(0)
  const ex = entry.exercise
  const show = (result: Parsed | null, next: Ai = null) => { question.current++; setSaid(result); setAi(next) }
  const read = (choice?: Choice) => show(parseSets(text, { ...doneValues(entry), sets: entry.slots.length, kind: ex.kind }, choice))
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) read() }
  const save = async (result: Extract<Parsed, { type: 'sets' | 'skip' }>) => { if (await onSave(result)) { setText(''); show(null) } }
  const ask = async () => {
    show({ type: 'unknown' }, { step: 'asking' })
    const mine = question.current
    const reply = await askAi('parse', parseInput(text, entry))
    if (mine !== question.current) return
    if (!reply.ok) return show({ type: 'unknown' }, { step: 'failed', error: reply.error })
    const answer = readAnswer(reply.data, ex)
    show(answer.said, { step: 'answered', note: answer.note })
  }

  const logged = entry.slots.map((s) => `${s.no}:${s.row?.weight_kg}:${s.row?.reps}:${s.row?.status}`).join()
  useEffect(() => () => { question.current++; setAi((now) => (now?.step === 'asking' ? null : now)) }, [logged])

  const saved = entry.slots.filter((s) => s.row && isDone(s.row)).length
  const noWeight = said?.type === 'sets' && said.sets.some((s) => needsWeight(ex, s.weight))
  const short = said?.type === 'sets' ? entry.planned - said.sets.length : 0
  const byHand = <Button onClick={() => onSteppers(said?.type === 'sets' ? said.sets : undefined)}>Set the numbers</Button>
  const note = ai?.step === 'answered' && ai.note ? <span className="mb-2 block wrap-anywhere">{ai.note}</span> : null

  return (
    <form onSubmit={submit} className="mt-4 space-y-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Or type what you did" placeholder={ex.kind === 'time' ? 'e.g. 40 seconds' : ex.kind === 'bodyweight' ? 'e.g. 12, 12, 10' : 'e.g. 20 instead of 30'} maxLength={200} autoComplete="off" enterKeyHint="done" value={text} onChange={(e) => { setText(e.target.value); show(null) }} />
        </div>
        <Button type="submit" disabled={!text.trim()}>Check</Button>
      </div>
      {said?.type === 'choose' && (
        <Notice>
          <span className="mb-2 block">Is {said.value} the weight or the reps?</span>
          <span className="grid grid-cols-2 gap-2">{said.options.map((o) => <Button key={o} onClick={() => read(o)}>{said.value} {o === 'weight' ? 'kg' : 'reps'}</Button>)}</span>
        </Notice>
      )}
      {ai?.step === 'asking' && (
        <Notice>
          <span className="mb-2 block">Asking the AI. This can take a few seconds.</span>
          <Button onClick={() => show({ type: 'unknown' })}>Cancel</Button>
        </Notice>
      )}
      {ai?.step === 'failed' && (
        <Notice tone="bad">
          <span className="mb-2 block">{ai.error}</span>
          <span className="flex flex-wrap gap-2"><Button onClick={() => void ask()}>Try again</Button>{byHand}</span>
        </Notice>
      )}
      {ai?.step !== 'asking' && ai?.step !== 'failed' && (said?.type === 'unknown' || noWeight) && (
        <Notice tone="warn">
          <span className="mb-2 block">{noWeight ? 'Add the weight too, for example 3x10 at 20.' : ai ? 'The AI could not read sets for this exercise. Set the numbers yourself.' : 'I could not read that. Try 3x10 at 20, or set the numbers yourself.'}</span>
          {note}
          <span className="flex flex-wrap gap-2">{!ai && !noWeight && navigator.onLine && isBuiltIn(ex.id) && <Button onClick={() => void ask()}>Ask the AI</Button>}{byHand}</span>
        </Notice>
      )}
      {said?.type === 'skip' && <Notice><span className="mb-2 block">{ai && 'Suggestion from the AI. '}This will skip the sets that are left.</span>{note}<Confirm text="Skip" onYes={() => void save(said)} onNo={() => show(null)} /></Notice>}
      {said?.type === 'sets' && !noWeight && (
        <Notice>
          {ai && <span className="block font-medium">Suggestion from the AI. Check it first.</span>}
          <span className="block">This will save {count(said.sets.length, 'set')}{saved > 0 && `, replacing the ${count(saved, 'set')} already saved`}:</span>
          <span className="mb-2 block font-num text-2xl font-semibold tabular-nums">{setsText(ex, said.sets.map((s) => ({ weight_kg: s.weight, reps: s.reps })))}</span>
          {short > 0 && <span className="mb-2 block">{short === 1 ? 'The last planned set' : `The last ${short} planned sets`} will be marked as skipped.</span>}
          {note}
          <Confirm text="Save" onYes={() => void save(said)} onNo={() => show(null)} />
          {ai && <Button className="mt-2 w-full" onClick={() => onSteppers(said.sets)}>Change the numbers</Button>}
        </Notice>
      )}
    </form>
  )
}

const Confirm = ({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) => (
  <span className="grid grid-cols-2 gap-2"><Button look="main" onClick={onYes}>{text}</Button><Button onClick={onNo}>Cancel</Button></span>
)
