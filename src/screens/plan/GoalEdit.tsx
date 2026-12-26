import { WEEKDAYS } from '@/data/basePlan'
import { allExercises, exercise } from '@/data/exercises'
import { addedIn, cutsIn, defaultRange, gymHas, GOAL_SETS, MAX_ADDED, withoutSpareCuts, type GoalChange, type GoalInput } from '@/rules/goal'
import { Button, Stepper } from '@/ui/kit'
import { Select } from './controls'

export function GoalEdit({ changes, input, onChange }: { changes: GoalChange[]; input: GoalInput; onChange: (c: GoalChange[]) => void }) {
  const has = gymHas(input.equipment)
  const added = addedIn(changes), cuts = cutsIn(changes)
  const options = allExercises().filter((e) => input.muscles.includes(e.muscle) && has(e))
  const days = input.settings.training_days.toSorted((a, b) => a - b)
  const update = (next: GoalChange[]) => onChange(withoutSpareCuts([...next, ...cuts]))
  const set = (i: number, patch: Partial<GoalChange>) => update(added.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const unused = options.find((e) => !added.some((c) => c.exercise_id === e.id))
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-bold">Edit the extra exercises</h3>
      {added.map((c, i) => {
        const timed = exercise(c.exercise_id).kind === 'time'
        return (
          <fieldset key={i} className="space-y-3 rounded-2xl bg-sunk p-3">
            <legend className="sr-only">Exercise {i + 1}</legend>
            <Select label="Exercise" value={c.exercise_id} onChange={(e) => set(i, { exercise_id: e.target.value, ...defaultRange(exercise(e.target.value)) })}>
              {options.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
            <Select label="Day" value={c.weekday} onChange={(e) => set(i, { weekday: Number(e.target.value) })}>
              {days.map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Stepper label={timed ? 'Lowest seconds' : 'Lowest reps'} value={c.rep_min} min={1} max={600} step={timed ? 5 : 1} onChange={(n) => set(i, { rep_min: Math.round(n) })} />
              <Stepper label={timed ? 'Highest seconds' : 'Highest reps'} value={c.rep_max} min={1} max={600} step={timed ? 5 : 1} onChange={(n) => set(i, { rep_max: Math.round(n) })} />
            </div>
            <Button className="w-full" onClick={() => update(added.filter((_, j) => j !== i))}>Remove {exercise(c.exercise_id).name}</Button>
          </fieldset>
        )
      })}
      {added.length < MAX_ADDED && unused && days.length > 0 && (
        <Button className="w-full" onClick={() => update([...added, { weekday: days.find((d) => !added.some((c) => c.weekday === d)) ?? days[0], exercise_id: unused.id, sets: GOAL_SETS, ...defaultRange(unused) }])}>Add an exercise</Button>
      )}
      {cuts.map((c) => (
        <div key={`${c.weekday}${c.exercise_id}`} className="flex items-center justify-between gap-2 rounded-2xl bg-sunk py-1 pr-1 pl-3">
          <span>{exercise(c.exercise_id).name} on {WEEKDAYS[c.weekday]} has 1 set less.</span>
          <Button look="quiet" className="shrink-0" onClick={() => onChange(changes.filter((o) => o !== c))}>Put it back</Button>
        </div>
      ))}
    </div>
  )
}
