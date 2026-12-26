import { useState } from 'react'
import { WEEKDAYS } from '@/data/basePlan'
import { exercise, type Exercise } from '@/data/exercises'
import type { PlanItem } from '@/data/types'
import { limitsFor, MAX_SETS, outcome, type NewItem, type PlanChange } from '@/rules/changes'
import { Button, Stepper } from '@/ui/kit'
import { Check, Select } from './controls'
import { choices, dayItems, setsText } from './edit'

interface Props {
  change: PlanChange; planItems: PlanItem[]; trainingDays: number[]; has: (e: Exercise) => boolean
  /** Why it is not possible, or null */
  problem: string | null
  on: boolean; onSwitch: (on: boolean) => void; onEdit: (c: PlanChange) => void
}
const VERB: Record<PlanChange['op'], string> = { add: 'Add', remove: 'Remove', swap: 'Swap', edit: 'Change' }

export function ChangeRow({ change, planItems, trainingDays, has, problem, on, onSwitch, onEdit }: Props) {
  const [open, setOpen] = useState(false)
  const { before, after } = outcome(change, planItems)
  const name = exercise(change.exercise_id).name
  return (
    <li className="space-y-1 py-3">
      <Check checked={on && !problem} disabled={problem !== null} onChange={onSwitch}>
        <span className="block text-sm text-soft">{WEEKDAYS[change.weekday]}</span>
        <span className="block font-medium">{VERB[change.op]} {name}{change.op === 'swap' && change.new_exercise_id && ` for ${exercise(change.new_exercise_id).name}`}</span>
        <span className="font-num text-lg tabular-nums">{after ? setsText(after) : before && setsText(before)}</span>
        {before && after && setsText(before) !== setsText(after) && <span className="text-soft"> instead of {setsText(before)}</span>}
      </Check>
      {problem && <p className="text-warn">Not possible. {problem}</p>}
      {change.why && <p className="break-words text-soft">Why: {change.why}</p>}
      {after && <Button look="quiet" className="-ml-4" aria-expanded={open} aria-label={`${open ? 'Finish editing' : 'Edit'} ${name} on ${WEEKDAYS[change.weekday]}`} onClick={() => setOpen(!open)}>{open ? 'Finish editing' : 'Edit'}</Button>}
      {after && open && <ChangeForm change={change} after={after} planItems={planItems} trainingDays={trainingDays} has={has} onEdit={onEdit} />}
    </li>
  )
}

function ChangeForm({ change, after, planItems, trainingDays, has, onEdit }: Pick<Props, 'change' | 'planItems' | 'trainingDays' | 'has' | 'onEdit'> & { after: NewItem }) {
  const e = exercise(after.exercise_id)
  const timed = e.kind === 'time', limits = limitsFor(e)
  const options = [e, ...choices(e.muscle, dayItems(planItems, change.weekday), has, false).filter((o) => o.id !== e.id)]
  const set = (patch: Partial<PlanChange>) => onEdit({ ...change, ...patch })
  const choose = (id: string) => set({ ...(change.op === 'swap' ? { new_exercise_id: id } : { exercise_id: id }), rep_min: null, rep_max: null })
  return (
    <fieldset className="space-y-3 rounded-2xl bg-sunk p-3">
      <legend className="sr-only">Edit this change</legend>
      {change.op !== 'edit' && <Select label="Exercise" value={e.id} onChange={(ev) => choose(ev.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>}
      {change.op === 'add' && <Select label="Day" value={change.weekday} onChange={(ev) => set({ weekday: Number(ev.target.value) })}>{[...new Set([change.weekday, ...trainingDays])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}</Select>}
      <Stepper label="Sets" value={after.sets} min={1} max={MAX_SETS} onChange={(n) => set({ sets: Math.round(n) })} />
      <div className="grid grid-cols-2 gap-3">
        <Stepper label={timed ? 'Lowest seconds' : 'Lowest reps'} value={after.rep_min} min={limits.min} max={limits.max} step={timed ? 5 : 1} onChange={(n) => set({ rep_min: Math.round(n) })} />
        <Stepper label={timed ? 'Highest seconds' : 'Highest reps'} value={after.rep_max} min={limits.min} max={limits.max} step={timed ? 5 : 1} onChange={(n) => set({ rep_max: Math.round(n) })} />
      </div>
    </fieldset>
  )
}
