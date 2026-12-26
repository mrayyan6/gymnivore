import { useState } from 'react'
import { muscleLabel, type Exercise } from '@/data/exercises'
import type { Muscle, PlanItem } from '@/data/types'
import { NewExerciseButton } from '@/screens/guide/NewExercise'
import { Check, MusclePicker } from './controls'
import { choices } from './edit'

/** Lists exercises for one muscle. Without a fixed muscle it asks for one first. */
export function ExercisePicker({ fixed, day, has, busy, onPick }: { fixed?: Muscle; day: PlanItem[]; has: (e: Exercise) => boolean; busy: boolean; onPick: (e: Exercise) => void }) {
  const [chosen, setChosen] = useState<Muscle | null>(fixed ?? null)
  const [all, setAll] = useState(false)
  const list = chosen ? choices(chosen, day, has, all) : []
  return (
    <div className="space-y-4">
      {!fixed && <MusclePicker label="Which muscle?" value={chosen ? [chosen] : []} max={1} onChange={([m]) => setChosen(m ?? null)} />}
      {chosen && (
        <div>
          <Check checked={all} onChange={setAll}>Also show exercises my gym list does not cover</Check>
          {list.length ? (
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" disabled={busy} onClick={() => onPick(e)} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left font-medium active:bg-sunk disabled:opacity-50">
                    {e.name}{!has(e) && <span className="shrink-0 text-sm font-normal text-warn">Not in your gym</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-soft">Nothing else for {muscleLabel(chosen).toLowerCase()} here. {all ? 'Every exercise is already on this day.' : 'Tick the box above to see more.'}</p>}
        </div>
      )}
      <NewExerciseButton onMade={onPick} />
    </div>
  )
}
