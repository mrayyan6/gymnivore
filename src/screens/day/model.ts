import { exercise, type Exercise } from '@/data/exercises'
import type { Equipment, Muscle, PlanItem, SetRow, UserSettings, Workout } from '@/data/types'
import { fromDate, toDate, weekdayOf } from '@/lib/dates'
import { dayPlan, type DayItem, type DayPlan, type PlanInput } from '@/rules/plan'
import { groupSessions, nextTarget, rangeKey, type Session, type Target } from '@/rules/target'

export interface DayData extends PlanInput { settings: UserSettings; workouts: Workout[]; sets: SetRow[] }

/** Real calendar dates only, inside the years the database accepts. */
export const isDate = (s: string | undefined): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '2015-01-01' && s <= '2099-12-31' && toDate(fromDate(s)) === s

export const isLive = (s: SetRow) => !s.deleted
export const isDone = (s: SetRow) => !s.deleted && s.status !== 'skipped'

/** The plan for one weekday, as if it was chosen for this date. */
export const planFor = (input: PlanInput, weekday: number): DayPlan =>
  dayPlan({ ...input, settings: { ...input.settings, day_overrides: { ...input.settings.day_overrides, [input.date]: weekday } } })

/** The plan shown on a date. What was logged that day wins over training days that were changed later. */
export function planOn(data: DayData): DayPlan {
  const own = dayPlan(data)
  if (data.settings.day_overrides[data.date] !== undefined) return own
  const used = new Set(data.sets.filter((s) => isLive(s) && s.local_date === data.date).map((s) => s.workout_id))
  const logged = data.workouts.find((w) => !w.deleted && w.source === 'app' && w.local_date === data.date && w.plan_weekday != null && used.has(w.id))
  return logged?.plan_weekday && logged.plan_weekday !== own.weekday ? planFor(data, logged.plan_weekday) : own
}

export const normalWeekday = (date: string, trainingDays: number[]) => (trainingDays.includes(weekdayOf(date)) ? weekdayOf(date) : 0)

/** The choice is always stored, also for the normal plan. Otherwise sets logged for another plan would switch the day back. null means the normal plan. */
export const chooseDay = (settings: Pick<UserSettings, 'day_overrides' | 'training_days'>, date: string, weekday: number | null): Record<string, number> =>
  ({ ...settings.day_overrides, [date]: weekday ?? normalWeekday(date, settings.training_days) })

/** The first day the app was used, or the start of the return after a break. Planned days before it are never missed. */
export function startedOn(workouts: Workout[], sets: SetRow[], comebackStart: string | null): string | null {
  // Reads every set, and one screen or widget summary asks dozens of times about the same lists.
  if (known?.workouts === workouts && known.sets === sets && known.comebackStart === comebackStart) return known.start
  known = { workouts, sets, comebackStart, start: findStart(workouts, sets, comebackStart) }
  return known.start
}
let known: { workouts: Workout[]; sets: SetRow[]; comebackStart: string | null; start: string | null } | null = null
function findStart(workouts: Workout[], sets: SetRow[], comebackStart: string | null): string | null {
  const app = new Set(workouts.filter((w) => !w.deleted && w.source === 'app').map((w) => w.id))
  let first = comebackStart
  for (const s of sets) {
    if (!isDone(s) || !app.has(s.workout_id)) continue
    // An old day that was filled in later does not move the start back.
    const typed = s.done_at ? toDate(new Date(s.done_at)) : s.local_date
    const day = typed > s.local_date ? typed : s.local_date
    if (!first || day < first) first = day
  }
  return first
}

/** The first training day, while it is still ahead of this date. A day that was chosen by hand counts as training. */
export function startsLater({ workouts, sets, settings }: Pick<DayData, 'workouts' | 'sets' | 'settings'>, date: string): string | null {
  const start = startedOn(workouts, sets, settings.comeback_start)
  return start && date < start && settings.day_overrides[date] === undefined ? start : null
}

export interface Slot { no: number; row: SetRow | null }
/** Logged sets first in order, then a free number for every planned set that is still open. */
export function buildSlots(rows: SetRow[], planned: number): Slot[] {
  const slots: Slot[] = rows.map((row) => ({ no: row.set_no, row }))
  const used = new Set(rows.map((r) => r.set_no))
  for (let no = 1; slots.length < planned; no++) if (!used.has(no)) slots.push({ no, row: null })
  return slots.sort((a, b) => a.no - b.no)
}

/** Sets and range for an exercise added by hand: as in the plan when it is there, otherwise a normal default. */
export function specFor(id: string, planItems: PlanItem[]): Pick<DayItem, 'sets' | 'rep_min' | 'rep_max'> {
  const item = planItems.find((p) => !p.deleted && p.exercise_id === id)
  if (item) return { sets: item.sets, rep_min: item.rep_min, rep_max: item.rep_max }
  return exercise(id).kind === 'time' ? { sets: 3, rep_min: 30, rep_max: 60 } : { sets: 3, rep_min: 10, rep_max: 12 }
}

export interface Entry {
  exercise: Exercise
  from: 'plan' | 'goal' | 'extra'
  /** How many sets were planned. 0 means only what was logged is shown. */
  planned: number
  range: string
  target: Target | null
  step: number
  slots: Slot[]
  last: Session | null
}

/** Once a set is logged, its stored plan is the target, whatever changes elsewhere. */
function lockedTarget(rows: SetRow[], fresh: Target): Target {
  const first = rows.find((r) => r.planned_reps != null)
  if (!first || first.planned_reps == null) return fresh
  const same = first.planned_weight_kg === fresh.weight_kg && first.planned_reps === fresh.reps
  return same ? fresh : { weight_kg: first.planned_weight_kg, reps: first.planned_reps, trend: 'same', reason: 'The target from when you started this exercise.' }
}

function lastTime(sessions: Session[], range: string): Session | null {
  return sessions.findLast((s) => s.sets.some((x) => x.rep_range === range)) ?? sessions.at(-1) ?? null
}

export interface Group { muscle: Muscle; entries: Entry[] }
export interface DayView {
  /** Rest when no plan belongs to this date */
  plan: DayPlan
  /** False on old days from before the app was used */
  planCounts: boolean
  /** The first training day, when this date comes before it */
  starts: string | null
  when: 'past' | 'today' | 'future'
  groups: Group[]
  /** Live workouts of this date that have sets */
  workouts: Workout[]
  /** An old day that only has FitNotes sets */
  imported: boolean
}

export function buildDay(data: DayData, today: string, added: string[] = []): DayView {
  const { date, settings, planItems } = data
  const when = date === today ? 'today' : date < today ? 'past' : 'future'
  const daySets = data.sets.filter((s) => isLive(s) && s.local_date === date)
  const used = new Set(daySets.map((s) => s.workout_id))
  const workouts = data.workouts.filter((w) => !w.deleted && used.has(w.id))
  const hasApp = workouts.some((w) => w.source === 'app')
  const imported = when === 'past' && workouts.length > 0 && !hasApp
  const start = startedOn(data.workouts, data.sets, settings.comeback_start)
  const planCounts = when !== 'past' || workouts.some((w) => w.source === 'app' && w.plan_weekday != null) || settings.day_overrides[date] !== undefined || (!workouts.some((w) => w.source === 'fitnotes') && start !== null && date >= start)
  const starts = startsLater(data, date)
  const plan: DayPlan = planCounts && !starts ? planOn(data) : { weekday: 0, items: [], easyWeek: null }

  const items = new Map<string, DayItem>()
  for (const i of plan.items) items.set(i.exercise_id, { ...i, sets: i.sets + (items.get(i.exercise_id)?.sets ?? 0) })
  const logged = [...daySets].sort((a, b) => (a.done_at ?? '').localeCompare(b.done_at ?? '')).map((s) => s.exercise_id)
  const ids = new Set([...items.keys(), ...logged, ...added])

  const groups = new Map<Muscle, Entry[]>()
  for (const id of ids) {
    const ex = exercise(id)
    const item = items.get(id)
    const rows = daySets.filter((s) => s.exercise_id === id).sort((a, b) => a.set_no - b.set_no)
    const spec = item ?? specFor(id, planItems)
    const open = item || added.includes(id) || (when === 'today' && rows.some((r) => r.planned_reps != null))
    const step = settings.weight_steps[id] ?? ex.step
    const range = rows.find((r) => r.rep_range)?.rep_range ?? rangeKey(spec.rep_min, spec.rep_max)
    const sessions = groupSessions(data.sets.filter((s) => s.exercise_id === id && s.local_date < date))
    const target = open || rows.some((r) => r.planned_reps != null)
      ? lockedTarget(rows, nextTarget({ exercise: ex, rep_min: spec.rep_min, rep_max: spec.rep_max, sessions, date, startWeight: settings.start_weights[id], comebackStart: settings.comeback_start, step }))
      : null
    const planned = open ? spec.sets : 0
    const entry: Entry = { exercise: ex, from: item?.from ?? 'extra', planned, range, target, step, slots: buildSlots(rows, planned), last: lastTime(sessions, range) }
    groups.set(ex.muscle, [...(groups.get(ex.muscle) ?? []), entry])
  }
  return { plan, planCounts, starts, when, imported, workouts, groups: [...groups].map(([muscle, entries]) => ({ muscle, entries })) }
}

/** The weight and reps an open set gets when it is marked done. Weight is null when the user has to choose one first. */
export function doneValues({ exercise: ex, target, slots }: Pick<Entry, 'exercise' | 'target' | 'slots'>): { weight: number | null; reps: number } {
  const earlier = ex.kind === 'weight' ? slots.findLast((s) => s.row && isDone(s.row) && s.row.weight_kg)?.row?.weight_kg : null
  return { weight: target?.weight_kg ?? earlier ?? null, reps: target?.reps ?? slots.findLast((s) => s.row?.reps)?.row?.reps ?? 10 }
}
export const needsWeight = (ex: Pick<Exercise, 'kind'>, weight: number | null) => ex.kind === 'weight' && !weight

/** True once Finish workout was tapped for everything logged that day. */
export const isFinished = (workouts: Workout[]) => { const app = workouts.filter((w) => w.source === 'app'); return app.length > 0 && app.every((w) => w.finished_at) }

export interface Tally { planned: number; done: number; changed: number; skipped: number; left: number }
export function tally(entries: Entry[]): Tally {
  const slots = entries.flatMap((e) => e.slots)
  const rows = slots.flatMap((s) => s.row ?? [])
  return {
    planned: slots.length, done: rows.filter(isDone).length, changed: rows.filter((r) => r.status === 'changed').length,
    skipped: rows.filter((r) => r.status === 'skipped').length, left: slots.filter((s) => !s.row).length,
  }
}

/** Equipment types the gym has, plus exercises the user linked to a machine by hand. */
export function gymHas(equipment: Equipment[]) {
  const mine = equipment.filter((e) => !e.deleted && e.confirmed)
  return { types: new Set(mine.map((e) => e.type)), exercises: new Set(mine.flatMap((e) => e.exercise_ids)) }
}
