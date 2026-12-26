import { useState } from 'react'
import { allExercises, isAvailable, muscleLabel, type Exercise } from '@/data/exercises'
import { useRows } from '@/lib/useData'
import { NewExerciseButton } from '@/screens/guide/NewExercise'
import { Button, Field, MuscleTag, Sheet } from '@/ui/kit'
import { gymHas } from './model'

interface Props { inDay: ReadonlySet<string>; onPick: (exerciseId: string) => void; onClose: () => void }
export const AddExercise = ({ open, ...p }: Props & { open: boolean }) => <Sheet title="Add another exercise" open={open} onClose={p.onClose}><Picker {...p} /></Sheet>

function Picker({ inDay, onPick, onClose }: Props) {
  const equipment = useRows('equipment')
  const [search, setSearch] = useState('')
  const [all, setAll] = useState(false)
  if (!equipment) return null
  const gym = gymHas(equipment)
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const found = allExercises().filter((e) => !inDay.has(e.id) && words.every((w) => `${e.name} ${muscleLabel(e.muscle)}`.toLowerCase().includes(w)))
  const here = (e: Exercise) => gym.exercises.has(e.id) || isAvailable(e, gym.types)
  const mine = found.filter(here), other = found.filter((e) => !here(e))
  const list = (items: Exercise[]) => (
    <ul className="divide-y divide-line">
      {items.map((e) => (
        <li key={e.id}><button type="button" onClick={() => { onPick(e.id); onClose() }} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left active:bg-sunk">
          <span>{e.name}</span><MuscleTag muscle={e.muscle} />
        </button></li>
      ))}
    </ul>
  )
  return (
    <div className="space-y-3">
      <Field label="Search by name or muscle" type="search" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} />
      {mine.length ? list(mine) : <p className="text-soft">{other.length ? 'Nothing your gym has matches this.' : 'No exercise matches this. Try a shorter word.'}</p>}
      {other.length > 0 && (all
        ? <div><h3 className="font-semibold">Your gym may not have these</h3>{list(other)}</div>
        : <Button className="w-full" onClick={() => setAll(true)}>Show {other.length} your gym may not have</Button>)}
      <NewExerciseButton name={search} onMade={(e) => { onPick(e.id); onClose() }} />
    </div>
  )
}
