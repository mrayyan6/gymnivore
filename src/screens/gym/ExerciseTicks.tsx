import { allExercises, MUSCLES } from '@/data/exercises'
import { MuscleTag } from '@/ui/kit'
import { Check } from '@/screens/plan/controls'
import { TICKS_MAX } from './gym'

/** For machines the app does not know: the user ticks what can be done on it. */
export function ExerciseTicks({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const full = value.length >= TICKS_MAX
  return (
    <fieldset>
      <legend className="font-medium">What can you do on it?</legend>
      <p className="text-sm text-soft">{full ? `You can tick up to ${TICKS_MAX}.` : 'Tick the exercises, so your plan can use it.'}</p>
      {MUSCLES.map((m) => (
        <div key={m.id} className="mt-3">
          <MuscleTag muscle={m.id} />
          {allExercises().filter((e) => e.muscle === m.id && e.needs.length > 0).map((e) => {
            const on = value.includes(e.id)
            return <Check key={e.id} checked={on} disabled={full && !on} onChange={(tick) => onChange(tick ? [...value, e.id] : value.filter((id) => id !== e.id))}>{e.name}</Check>
          })}
        </div>
      ))}
    </fieldset>
  )
}
