import type { SetRow, Workout } from '@/data/types'
import { change, db, inOneGo as together, remove, save, stableId, userId } from '@/lib/db'
import type { ParsedSet } from '@/rules/parse'
import { buildSlots, doneValues, isDone, isLive, needsWeight, type Entry, type Slot } from './model'

/** Where a set belongs. weekday 0 is a rest day. */
export interface DayRef { date: string; weekday: number; focusId: string | null }
type Values = Pick<ParsedSet, 'weight' | 'reps'>
export type Undo = () => Promise<void>
type NewSet = Omit<SetRow, 'user_id' | 'updated_at'>

/** Saves run one after another, so a quick second tap sees what the first one saved. */
let queue: Promise<unknown> = Promise.resolve()
function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job)
  queue = next.catch(() => {})
  return next
}
const inOneGo = <T>(job: () => Promise<T>) => { const d = db(); return together(d, [d.workouts, d.sets, d.pending], job) }

export const workoutId = (ref: Pick<DayRef, 'date' | 'weekday'>) => stableId(`workout:${userId()}:${ref.date}:${ref.weekday}`)
export const setId = (workout: string, exerciseId: string, no: number) => stableId(`set:${workout}:${exerciseId}:${no}`)

const clean = (entry: Pick<Entry, 'exercise'>, v: Values) => ({
  weight_kg: entry.exercise.kind === 'time' || (entry.exercise.kind === 'bodyweight' && !v.weight) ? null : v.weight,
  reps: Math.max(0, Math.round(v.reps)),
})
function statusOf(kind: Entry['exercise']['kind'], planned: { weight: number | null; reps: number | null }, now: { weight_kg: number | null; reps: number }): SetRow['status'] {
  if (planned.reps == null) return 'done'
  const weightAsPlanned = (planned.weight ?? 0) === (now.weight_kg ?? 0) || (planned.weight == null && kind === 'weight')
  return weightAsPlanned && planned.reps === now.reps ? 'done' : 'changed'
}

const liveRows = async (date: string, exerciseId: string) =>
  (await db().sets.where('[exercise_id+local_date]').equals([exerciseId, date]).toArray()).filter(isLive).sort((a, b) => a.set_no - b.set_no)

/** Saves the workout first when it does not exist yet, then the sets. Returns a way to put everything back. */
async function write(ref: DayRef, rows: NewSet[]): Promise<Undo> {
  const before = await db().sets.bulkGet(rows.map((r) => r.id))
  const ids = [...new Set(rows.map((r) => r.workout_id))]
  await inOneGo(async () => {
    for (const id of ids) {
      const old = await db().workouts.get(id)
      if (!old || old.deleted) await save('workouts', { id, local_date: ref.date, plan_weekday: ref.weekday || null, focus_id: ref.focusId, source: 'app', note: '', finished_at: null })
    }
    await save('sets', rows)
  })
  return () => inOrder(() => inOneGo(async () => {
    await save('sets', rows.map((r, i) => before[i] ?? { ...r, deleted: true }))
    for (const id of ids) await tidy(id)
  }))
}

/** A workout with no sets and no note is removed. It comes back when its sets come back. */
async function tidy(id: string) {
  const workout = await db().workouts.get(id)
  if (!workout) return
  const empty = !(await db().sets.where('workout_id').equals(id).toArray()).some(isLive)
  if (empty && !workout.note && !workout.deleted) await remove('workouts', id)
  if (!empty && workout.deleted) await change('workouts', id, { deleted: false })
}

/** Turns values per set into rows. Saved sets keep their id and their stored plan. null means skipped. */
async function toRows(ref: DayRef, entry: Entry, existing: SetRow[], list: (Slot & { value: Values | null })[]): Promise<NewSet[]> {
  const home = existing[0]?.workout_id ?? (await workoutId(ref))
  const { target, exercise: ex } = entry
  return Promise.all(list.map(async ({ no, row: old, value }): Promise<NewSet> => {
    const row: NewSet = old ?? {
      id: await setId(home, ex.id, no), deleted: false, workout_id: home, local_date: ref.date, exercise_id: ex.id, set_no: no,
      planned_weight_kg: target?.weight_kg ?? null, planned_reps: target?.reps ?? null, rep_range: entry.range,
      weight_kg: null, reps: null, effort: null, status: 'done', placeholder: false, done_at: null,
    }
    const done_at = (row.status !== 'skipped' && row.done_at) || new Date().toISOString()
    if (!value) return { ...row, weight_kg: null, reps: null, effort: null, status: 'skipped', placeholder: false, done_at }
    const now = clean(entry, value)
    if (needsWeight(ex, now.weight_kg)) throw new Error('Choose a weight first.')
    return { ...row, ...now, placeholder: false, done_at, status: statusOf(ex.kind, { weight: row.planned_weight_kg, reps: row.planned_reps }, now) }
  }))
}

/** Fills only sets that are still open. Returns null when there is nothing left, so tapping twice changes nothing. */
const fillOpen = (ref: DayRef, entry: Entry, value: Values | null, only?: number) => inOrder(async () => {
  const existing = await liveRows(ref.date, entry.exercise.id)
  const open = buildSlots(existing, entry.planned).filter((s) => !s.row && (only === undefined || s.no === only))
  return open.length ? write(ref, await toRows(ref, entry, existing, open.map((slot) => ({ ...slot, value })))) : null
})
export const logRemaining = (ref: DayRef, entry: Entry, value: Values) => fillOpen(ref, entry, value)
/** Logs every open set of a whole day as planned. Exercises that still need a weight are left open. One undo for all of it. */
export async function logDay(ref: DayRef, entries: Entry[]): Promise<{ sets: number; undo: Undo } | null> {
  const undos: Undo[] = []
  let sets = 0
  for (const entry of entries) {
    const open = entry.slots.filter((s) => !s.row).length, value = doneValues(entry)
    if (!open || needsWeight(entry.exercise, value.weight)) continue
    const undo = await logRemaining(ref, entry, value)
    if (undo) { undos.push(undo); sets += open }
  }
  return sets ? { sets, undo: async () => { for (const undo of undos.reverse()) await undo() } } : null
}
export const logOne = (ref: DayRef, entry: Entry, no: number, value: Values) => fillOpen(ref, entry, value, no)
export const skipRemaining = (ref: DayRef, entry: Entry) => fillOpen(ref, entry, null)

/** Replaces the whole exercise with these sets. Planned sets that were not done are kept as skipped. */
export const logSets = (ref: DayRef, entry: Entry, values: Values[]) => inOrder(async () => {
  const existing = await liveRows(ref.date, entry.exercise.id)
  const keep = Math.max(entry.planned, values.length)
  const slots = buildSlots(existing, keep)
  const rows = await toRows(ref, entry, existing, slots.slice(0, keep).map((slot, i) => ({ ...slot, value: values[i] ?? null })))
  const extra = slots.slice(keep).flatMap((s) => (s.row ? [{ ...s.row, deleted: true }] : []))
  return write(ref, [...rows, ...extra])
})

export const editSet = (ref: DayRef, entry: Entry, row: SetRow, value: Values) =>
  inOrder(async () => write(ref, await toRows(ref, entry, [row], [{ no: row.set_no, row, value }])))

export const deleteSet = (ref: DayRef, row: SetRow) => inOrder(async () => {
  const undo = await write(ref, [{ ...row, deleted: true }])
  await inOneGo(() => tidy(row.workout_id))
  return undo
})

export const setEffort = (row: SetRow, effort: SetRow['effort']) => inOrder(() => change('sets', row.id, { effort }))

export const finishWorkouts = (workouts: Workout[]) => inOrder(async () => {
  const open = workouts.filter((w) => w.source === 'app' && !w.finished_at)
  const at = new Date().toISOString()
  for (const w of open) await change('workouts', w.id, { finished_at: at })
  return () => inOrder(async () => { for (const w of open) await change('workouts', w.id, { finished_at: null }) })
})
export const saveNote = (workout: Workout, note: string) => inOrder(() => change('workouts', workout.id, { note: note.trim().slice(0, 1000) }))

/** The last set that was really done. The question about doing more belongs to it. */
export const lastDone = (entry: Entry) => entry.slots.findLast((s) => s.row && isDone(s.row))?.row ?? null
