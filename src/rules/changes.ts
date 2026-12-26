import type { AiOutput } from '@/ai/contract'
import { WEEKDAYS } from '@/data/basePlan'
import { exercise, hasExercise, type Exercise } from '@/data/exercises'
import type { Equipment, Muscle, PlanItem, Row, UserSettings } from '@/data/types'
import { defaultRange, GOAL_SETS, gymHas, MAX_MINUTES, minutesFor, secondsFor } from './goal'
import { setsPerMuscle } from './plan'

/** One change to the normal plan, as the AI proposes it and the user can edit it. */
export type PlanChange = AiOutput<'plan'>['changes'][number]
export type NewItem = Omit<PlanItem, keyof Row>
export type Numbers = Pick<PlanItem, 'sets' | 'rep_min' | 'rep_max'>

export const MAX_SETS = 6, MAX_WEEK_CHANGE = 6, PRIORITY_SETS = 10
const REPS = { min: 4, max: 30 }, SECONDS = { min: 20, max: 120 }
/** Highest position the database accepts */
const LAST_POSITION = 100

export const limitsFor = (e: Exercise) => (e.kind === 'time' ? SECONDS : REPS)
const live = (items: PlanItem[]) => items.filter((p) => !p.deleted)
const matches = (c: PlanChange, p: Pick<PlanItem, 'weekday' | 'exercise_id'>) => c.weekday === p.weekday && c.exercise_id === p.exercise_id
const targetOf = (c: PlanChange, items: PlanItem[]) => (c.op === 'add' ? undefined : live(items).find((p) => matches(c, p)))

/** Sets and range stay the same, unless one counts seconds and the other counts reps. */
export function swapped(item: PlanItem, e: Exercise): Pick<PlanItem, 'exercise_id' | 'rep_min' | 'rep_max'> {
  const sameUnit = (exercise(item.exercise_id).kind === 'time') === (e.kind === 'time')
  return { exercise_id: e.id, ...(sameUnit ? { rep_min: item.rep_min, rep_max: item.rep_max } : defaultRange(e)) }
}

/** The plan row before and after one change. before is missing for an added exercise, after for a removed one. */
export function outcome(c: PlanChange, items: PlanItem[]): { before?: PlanItem; after?: NewItem } {
  const before = targetOf(c, items)
  if (c.op === 'remove' || (c.op !== 'add' && !before)) return { before }
  const e = exercise((c.op === 'swap' && c.new_exercise_id) || c.exercise_id)
  const start = before ? { sets: before.sets, ...swapped(before, e) } : { sets: GOAL_SETS, exercise_id: e.id, ...defaultRange(e) }
  const { sets, rep_min, rep_max } = c
  return { before, after: { ...start, weekday: c.weekday, position: before?.position ?? 0, sets: sets ?? start.sets, rep_min: rep_min ?? start.rep_min, rep_max: rep_max ?? start.rep_max } }
}

/** The whole plan with these changes in it, in any order. Rows that did not change are the same objects, and removed rows are marked deleted. */
export function applyChanges(items: PlanItem[], changes: PlanChange[]): (PlanItem | NewItem)[] {
  const done = new Map<PlanItem, PlanItem>()
  const extra = new Map<number, NewItem[]>()
  for (const c of changes) {
    const { before, after } = outcome(c, items)
    if (before && !done.has(before)) done.set(before, after ? { ...before, ...after } : { ...before, deleted: true })
    if (!before && after) extra.set(c.weekday, [...(extra.get(c.weekday) ?? []), after])
  }
  let plan: PlanItem[] = items.map((p) => done.get(p) ?? p)
  const added: NewItem[] = []
  for (const [weekday, list] of extra) {
    const day = live(plan).filter((p) => p.weekday === weekday).sort((a, b) => a.position - b.position)
    let next = (day.at(-1)?.position ?? -1) + 1
    if (next + list.length - 1 > LAST_POSITION) {
      plan = plan.map((p) => (day.includes(p) ? { ...p, position: day.indexOf(p) } : p))
      next = day.length
    }
    added.push(...list.map((item, i) => ({ ...item, position: next + i })))
  }
  return [...plan, ...added]
}
export const changedRows = (items: PlanItem[], changes: PlanChange[]) => applyChanges(items, changes).filter((p) => !(items as (PlanItem | NewItem)[]).includes(p))
/** What is really trained each week: no deleted rows and no days off. */
export const trained = <T extends NewItem>(items: T[], trainingDays: number[]) => items.filter((p) => !('deleted' in p && p.deleted) && trainingDays.includes(p.weekday))

export interface ChangeInput {
  planItems: PlanItem[]
  equipment: Pick<Equipment, 'type' | 'exercise_ids' | 'confirmed' | 'deleted'>[]
  settings: Pick<UserSettings, 'training_days' | 'priority_muscles'>
}

/** Why one change is not possible, whatever the others do. */
function problemAlone(c: PlanChange, input: ChangeInput): string | null {
  const { before, after } = outcome(c, input.planItems)
  const day = WEEKDAYS[c.weekday]
  if (!day) return 'That is not a day of the week.'
  if (c.op !== 'add' && !before) return `${exercise(c.exercise_id).name} is not in your plan on ${day}.`
  if (!after) return null
  if (c.op === 'swap' && (!c.new_exercise_id || c.new_exercise_id === c.exercise_id)) return 'No other exercise was given for this swap.'
  if (!hasExercise(after.exercise_id)) return 'That exercise is not in the app.'
  const e = exercise(after.exercise_id)
  const isNew = after.exercise_id !== before?.exercise_id
  if (!input.settings.training_days.includes(c.weekday)) return `${day} is a day off.`
  if (isNew && !gymHas(input.equipment)(e)) return `Your gym list has nothing for ${e.name}.`
  const keepsSets = !isNew && after.sets === before?.sets
  const keepsRange = !isNew && after.rep_min === before?.rep_min && after.rep_max === before.rep_max
  if (keepsSets && keepsRange) return 'This is what your plan says already.'
  if (!keepsSets && !(Number.isInteger(after.sets) && after.sets >= 1 && after.sets <= MAX_SETS)) return `Use 1 to ${MAX_SETS} sets.`
  const { min, max } = limitsFor(e)
  const goodRange = Number.isInteger(after.rep_min) && Number.isInteger(after.rep_max) && after.rep_min >= min && after.rep_min <= after.rep_max && after.rep_max <= max
  return keepsRange || goodRange ? null : `Use ${min} to ${max} ${e.kind === 'time' ? 'seconds' : 'reps'}, with the lowest number first.`
}

interface Conflict { reason: string; causedBy: (c: PlanChange) => boolean }
/** The first rule the finished week breaks. */
function firstConflict(changes: PlanChange[], { planItems, settings }: ChangeInput): Conflict | null {
  const days = settings.training_days
  const before = trained(planItems, days), after = trained(applyChanges(planItems, changes), days)
  const sum = (list: NewItem[]) => list.reduce((n, p) => n + p.sets, 0)
  const weigh = (c: PlanChange, value: (list: NewItem[]) => number) => {
    if (!days.includes(c.weekday)) return 0
    const o = outcome(c, planItems)
    return value(o.after ? [o.after] : []) - value(o.before ? [o.before] : [])
  }
  for (const c of changes) {
    const o = outcome(c, planItems)
    if (!o.after || o.after.exercise_id === o.before?.exercise_id) continue
    const id = o.after.exercise_id
    if (after.filter((p) => p.weekday === c.weekday && p.exercise_id === id).length > 1) {
      return { reason: `${exercise(id).name} is already on ${WEEKDAYS[c.weekday]}.`, causedBy: (x) => x.weekday === c.weekday && x.op !== 'edit' && outcome(x, planItems).after?.exercise_id === id }
    }
  }
  for (const d of days) {
    const was = before.filter((p) => p.weekday === d), now = after.filter((p) => p.weekday === d)
    if (minutesFor(now) > MAX_MINUTES && secondsFor(now) > secondsFor(was)) {
      return { reason: `${WEEKDAYS[d]} would take about ${minutesFor(now)} minutes. The limit is ${MAX_MINUTES}.`, causedBy: (x) => x.weekday === d && weigh(x, secondsFor) > 0 }
    }
  }
  const from = sum(before), to = sum(after)
  if (Math.abs(to - from) > MAX_WEEK_CHANGE) {
    return { reason: `Your week would go from ${from} to ${to} sets. It can change by ${MAX_WEEK_CHANGE} at most in one go.`, causedBy: (x) => weigh(x, sum) * (to - from) > 0 }
  }
  for (const m of new Set(settings.priority_muscles)) {
    const direct = (list: NewItem[]) => setsPerMuscle(list, true)[m as Muscle]
    if (direct(before) >= PRIORITY_SETS && direct(after) < PRIORITY_SETS) {
      return { reason: `This would leave only ${direct(after)} ${m} sets a week. A priority muscle keeps at least ${PRIORITY_SETS}.`, causedBy: (x) => weigh(x, direct) < 0 }
    }
  }
  return null
}

/**
 * One answer per change: null when it is fine, otherwise a plain reason.
 * The finished week is judged as a whole, so the order does not matter. When it breaks a rule, the last change behind it is left out.
 * Changes the user switched off are only checked on their own.
 */
export function checkChanges(changes: PlanChange[], input: ChangeInput, off: ReadonlySet<number> = new Set()): (string | null)[] {
  const problems = changes.map((c) => problemAlone(c, input))
  let kept: number[] = []
  changes.forEach((c, i) => {
    if (problems[i] || off.has(i)) return
    if (kept.some((k) => matches(changes[k], c))) problems[i] = 'Another change already covers this exercise.'
    else kept.push(i)
  })
  const conflict = (list: number[]) => firstConflict(list.map((i) => changes[i]), input)
  const dropped: number[] = []
  for (let found = conflict(kept); found; found = conflict(kept)) {
    const last = kept.findLast((i) => found!.causedBy(changes[i])) ?? kept[kept.length - 1]
    problems[last] = found.reason
    dropped.push(last)
    kept = kept.filter((i) => i !== last)
  }
  // A change may only have been in the way of one that was left out later.
  for (const i of dropped) {
    const again = [...kept, i].sort((a, b) => a - b)
    if (!conflict(again)) { kept = again; problems[i] = null }
  }
  return problems
}
