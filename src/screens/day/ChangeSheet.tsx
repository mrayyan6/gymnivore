import { useState } from 'react'
import type { SetRow } from '@/data/types'
import type { ParsedSet } from '@/rules/parse'
import { Button, Sheet, Stepper } from '@/ui/kit'
import { doneValues, isDone, needsWeight, type Entry, type Slot } from './model'
import { count } from './text'

const MAX_SETS = 10

function ValueSteppers({ entry: { exercise: ex, step }, value, prefix = '', onChange }: { entry: Entry; value: ParsedSet; prefix?: string; onChange: (v: Partial<ParsedSet>) => void }) {
  const label = (text: string) => (prefix ? `${prefix} ${text.toLowerCase()}` : text)
  return (
    <div className={ex.kind === 'time' ? '' : 'grid grid-cols-2 gap-3'}>
      {ex.kind !== 'time' && <Stepper label={label(ex.load === 'added' ? 'Added weight' : 'Weight')} unit={ex.load === 'per hand' ? 'kg per hand' : 'kg'} step={step} value={value.weight ?? 0} onChange={(weight) => onChange({ weight })} />}
      <Stepper label={label(ex.kind === 'time' ? 'Seconds' : 'Reps')} unit={ex.perSide ? 'each side' : undefined} step={ex.kind === 'time' ? 5 : 1} max={600} value={value.reps} onChange={(reps) => onChange({ reps: Math.round(reps) })} />
    </div>
  )
}

/** What is saved now, with the plan for sets that are still open. */
function currentValues(entry: Entry): ParsedSet[] {
  const plan = doneValues(entry)
  const values = entry.slots.filter((s) => !s.row || isDone(s.row)).map(({ row }) => (row ? { weight: row.placeholder ? null : row.weight_kg, reps: row.reps ?? plan.reps } : plan))
  return values.length ? values : Array.from({ length: Math.max(1, entry.planned) }, () => plan)
}

interface ChangeProps { entry: Entry; start?: ParsedSet[]; onClose: () => void; onSave: (sets: ParsedSet[]) => Promise<boolean> }
export const ChangeSheet = ({ open, ...p }: ChangeProps & { open: boolean }) => <Sheet title={p.entry.exercise.name} open={open} onClose={p.onClose}><ChangeForm {...p} /></Sheet>

function ChangeForm({ entry, start, onClose, onSave }: ChangeProps) {
  const [sets, setSets] = useState<ParsedSet[]>(() => start ?? currentValues(entry))
  const [each, setEach] = useState(() => sets.some((s) => s.weight !== sets[0].weight || s.reps !== sets[0].reps))
  const ex = entry.exercise
  const missing = sets.some((s) => needsWeight(ex, s.weight))
  const resize = (n: number) => setSets(Array.from({ length: Math.round(n) }, (_, i) => sets[i] ?? sets[sets.length - 1]))
  return (
    <div className="space-y-4">
      <Stepper label="Number of sets" min={1} max={MAX_SETS} value={sets.length} onChange={resize} />
      {each
        ? sets.map((s, i) => <ValueSteppers key={i} entry={entry} prefix={`Set ${i + 1}`} value={s} onChange={(v) => setSets(sets.map((x, j) => (j === i ? { ...x, ...v } : x)))} />)
        : <ValueSteppers entry={entry} value={sets[0]} onChange={(v) => setSets(sets.map((x) => ({ ...x, ...v })))} />}
      {sets.length > 1 && <Button look="quiet" className="px-0" onClick={() => { if (each) setSets(sets.map(() => sets[0])); setEach(!each) }}>{each ? 'Make all sets the same' : 'Change each set'}</Button>}
      {missing && <p className="text-soft">Choose a weight first. If you are new to this one, start light.</p>}
      <Button look="main" className="min-h-14 w-full text-lg" disabled={missing} onClick={() => { void onSave(sets); onClose() }}>Save {count(sets.length, 'set')}</Button>
    </div>
  )
}

interface SetProps { entry: Entry; slot: Slot; onClose: () => void; onSave: (v: ParsedSet) => Promise<boolean>; onDelete: (row: SetRow) => Promise<boolean> }
export const SetSheet = ({ slot, ...p }: Omit<SetProps, 'slot'> & { slot: Slot | null }) => (
  <Sheet title={slot ? `${p.entry.exercise.name}, set ${p.entry.slots.findIndex((s) => s.no === slot.no && s.row?.id === slot.row?.id) + 1}` : ''} open={slot !== null} onClose={p.onClose}>{slot && <SetForm slot={slot} {...p} />}</Sheet>
)

function SetForm({ entry, slot: { row }, onClose, onSave, onDelete }: SetProps) {
  const [value, setValue] = useState<ParsedSet>(() => (row && isDone(row) ? { weight: row.placeholder ? null : row.weight_kg, reps: row.reps ?? 0 } : doneValues(entry)))
  const missing = needsWeight(entry.exercise, value.weight)
  return (
    <div className="space-y-4">
      <ValueSteppers entry={entry} value={value} onChange={(v) => setValue({ ...value, ...v })} />
      {missing && <p className="text-soft">Choose a weight first. If you are new to this one, start light.</p>}
      <Button look="main" className="min-h-14 w-full text-lg" disabled={missing} onClick={() => { void onSave(value); onClose() }}>Save this set</Button>
      {row && <Button look="danger" className="w-full" onClick={() => { void onDelete(row); onClose() }}>Delete this set</Button>}
    </div>
  )
}
