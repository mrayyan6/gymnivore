import { useState } from 'react'
import type { Muscle, SetRow, Workout } from '@/data/types'
import { completedPerMuscle } from '@/rules/plan'
import { Button, Card, MuscleTag } from '@/ui/kit'
import type { Run } from './ExerciseCard'
import { isFinished, type Tally } from './model'
import { musclesOf } from './month'
import { finishWorkouts, saveNote } from './store'
import { count } from './text'

/** The bottom of the page once something is logged: totals, a note, and Finish. */
export function WorkoutEnd({ workouts, sets, totals, run }: { workouts: Workout[]; sets: SetRow[]; totals: Tally; run: Run }) {
  const main = workouts.find((w) => w.note) ?? workouts[0]
  const [draft, setDraft] = useState<string | null>(null)
  const note = draft ?? main.note
  const app = workouts.filter((w) => w.source === 'app')
  const finished = isFinished(workouts)
  const perMuscle = completedPerMuscle(sets, true)
  const storeNote = async () => { if (note.trim() !== main.note) await saveNote(main, note); setDraft(null) }
  const details = [totals.changed > 0 && `${totals.changed} changed`, totals.skipped > 0 && `${totals.skipped} skipped`, totals.left > 0 && `${totals.left} not logged`].filter(Boolean).join(', ')

  return (
    <Card className="mt-8 space-y-4">
      <div>
        <h2 className="text-xl font-bold">{finished ? 'Workout finished' : 'This workout'}</h2>
        <p><span className="font-num text-3xl font-semibold tabular-nums">{totals.done}</span> {app.length ? `of ${count(totals.planned, 'set')} done` : `${totals.done === 1 ? 'set' : 'sets'} logged`}</p>
        {details && <p className="text-soft">{details}</p>}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {musclesOf(sets).map((m: Muscle) => <li key={m} className="inline-flex items-center gap-1.5"><MuscleTag muscle={m} /><span className="font-num font-semibold tabular-nums">{perMuscle[m]}</span></li>)}
      </ul>
      <label className="block">
        <span className="mb-1 block font-medium">Workout note</span>
        <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setDraft(e.target.value)} className="w-full rounded-2xl border border-line bg-bg px-3 py-2 text-ink" />
      </label>
      {draft !== null && draft.trim() !== main.note && <Button onClick={() => void run('', storeNote)}>Save note</Button>}
      {app.length > 0 && !finished && (
        <Button look={totals.left ? 'plain' : 'main'} className="min-h-14 w-full text-lg" onClick={() => void run('Workout finished.', async () => { await storeNote(); return finishWorkouts(workouts) })}>Finish workout</Button>
      )}
    </Card>
  )
}
