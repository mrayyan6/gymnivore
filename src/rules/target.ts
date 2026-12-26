import type { SetRow } from '@/data/types'
import type { Exercise } from '@/data/exercises'
import { addDays, daysBetween } from '@/lib/dates'

export interface Session { date: string; sets: SetRow[] }
export interface Target {
  /** null means there is no weight to suggest yet (or none is used) */
  weight_kg: number | null
  /** Reps, or seconds for timed exercises */
  reps: number
  trend: 'start' | 'up' | 'same' | 'down' | 'return'
  /** One short sentence for the user */
  reason: string
}
export interface TargetInput {
  exercise: Pick<Exercise, 'kind' | 'step'>
  rep_min: number; rep_max: number
  /** Every session of this exercise before `date`, oldest first. Use groupSessions. */
  sessions: Session[]
  date: string
  /** Confirmed by the user. Replaces the weight from imported history until the first session logged in the app. */
  startWeight?: number | null
  /** First day of the easier weeks. With a start weight and no older history, the lift still comes back in steps. */
  comebackStart?: string | null
  step?: number
}

export const rangeKey = (min: number, max: number) => `${min}-${max}`

/** Groups the sets of one exercise by day. Skipped, deleted and placeholder rows are left out. */
export function groupSessions(sets: SetRow[]): Session[] {
  const days = new Map<string, SetRow[]>()
  for (const s of sets) {
    if (s.deleted || s.placeholder || s.status === 'skipped' || s.reps == null) continue
    days.set(s.local_date, [...(days.get(s.local_date) ?? []), s])
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({ date, sets: list.sort((a, b) => a.set_no - b.set_no) }))
}

/** The heaviest weight done for at least 2 sets, or the middle one when all differ. */
export function workingWeight(sets: Pick<SetRow, 'weight_kg'>[]): number {
  const w = sets.map((s) => s.weight_kg ?? 0).sort((a, b) => a - b)
  if (!w.length) return 0
  const repeated = w.filter((x, i) => w.indexOf(x) !== i)
  return repeated.length ? Math.max(...repeated) : w[Math.floor((w.length - 1) / 2)]
}

/** Goes down in whole weight jumps, so the result always exists on the machine. */
function lower(weight: number, share: number, step: number, atLeast: number) {
  const jumps = Math.max(atLeast, Math.round((weight * (1 - share)) / step))
  const result = weight - jumps * step
  return result > 0 ? result : weight
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const kg = (n: number) => `${Number(n.toFixed(2))} kg`

interface Read { weight: number; reps: number; planned: number | null; plannedReps: number | null; short: number; effort: number | null }
function read(s: Session, repMin: number): Read {
  const weight = workingWeight(s.sets)
  const main = s.sets.filter((x) => (x.weight_kg ?? 0) >= weight)
  const planned = s.sets.some((x) => x.planned_weight_kg != null) ? Math.max(...s.sets.map((x) => x.planned_weight_kg ?? 0)) : null
  const plannedReps = s.sets.find((x) => x.planned_reps != null)?.planned_reps ?? null
  const goal = plannedReps ?? 0
  return {
    weight, planned, plannedReps,
    reps: Math.min(...main.map((x) => x.reps ?? 0)),
    short: s.sets.filter((x) => (x.reps ?? 0) < Math.max(goal, plannedReps == null ? 0 : Math.min(goal, repMin))).length,
    effort: s.sets.findLast((x) => x.effort != null)?.effort ?? null,
  }
}

const SHORT_BREAK = 14, LONG_BREAK = 28

export function nextTarget({ exercise, rep_min, rep_max, sessions, date, startWeight, comebackStart, step = exercise.step }: TargetInput): Target {
  const logged = sessions.filter((s) => s.date < date && s.sets.length)
  const before = [...oldWeight(logged, rep_min, startWeight, comebackStart), ...logged]
  const key = rangeKey(rep_min, rep_max)
  const own = before.filter((s) => s.sets.every((x) => x.rep_range == null || x.rep_range === key))
  let list = own.length ? own : before
  const imported = before.every((s) => s.sets.every((x) => x.planned_weight_kg == null && x.rep_range == null))
  if (list.length && imported && startWeight != null && exercise.kind !== 'time' && startWeight !== workingWeight(list[list.length - 1].sets)) {
    const last = list[list.length - 1]
    // Start the new weight at the bottom of the range.
    list = [...list.slice(0, -1), { ...last, sets: last.sets.map((x) => ({ ...x, weight_kg: startWeight, reps: rep_min - 1, effort: null })) }]
  }
  const timed = exercise.kind === 'time'
  const show = (w: number) => (timed || (exercise.kind === 'bodyweight' && w === 0) ? null : w)

  if (!list.length) {
    const weight = startWeight ?? null
    return {
      weight_kg: timed ? null : weight, reps: rep_min, trend: 'start',
      reason: weight == null && exercise.kind === 'weight' ? `First time. Find a weight that feels hard at ${rep_min} reps.` : 'First time in the app.',
    }
  }

  const last = list[list.length - 1]
  const now = read(last, rep_min)

  // Coming back after a break: 80, 90, then 100 percent, at most one step up a week.
  const ramp = returnRamp(list, date)
  if (ramp && !timed) {
    const base = workingWeight(ramp.before.sets)
    if (base > 0) {
      const weights = ramp.shares.map((s) => (s === 1 ? base : lower(base, s, step, s < 0.85 ? 1 : 0)))
      const goTo = (i: number): Target => {
        const share = Math.round(ramp.shares[i] * 100)
        return { weight_kg: weights[i], reps: rep_min, trend: 'return', reason: share === 100 ? `Back to your old weight of ${kg(base)}.` : `Easing back in at about ${share} percent of ${kg(base)}.` }
      }
      if (!ramp.after.length) return goTo(0)
      if (now.weight < base) {
        const stage = Math.max(0, weights.findLastIndex((w) => w <= now.weight))
        const allowed = Math.floor(daysBetween(ramp.after[0].date, date) / 7)
        return goTo(Math.min(ramp.shares.length - 1, stage + (now.short === 0 && allowed > stage ? 1 : 0)))
      }
    }
  } else if (ramp && !ramp.after.length) {
    return { weight_kg: null, reps: rep_min, trend: 'return', reason: 'Easing back in after a break.' }
  }

  const same = (reason: string, reps = now.plannedReps ?? now.reps, weight = now.weight): Target => ({ weight_kg: show(weight), reps: clamp(reps, rep_min, rep_max), trend: 'same', reason })
  const prev = list.length > 1 ? read(list[list.length - 2], rep_min) : null

  // Lighter than planned
  if (now.planned != null && now.planned > 0 && now.weight < now.planned && !timed) {
    const again = prev?.planned != null && prev.weight < prev.planned
    const managed = list.slice(0, -1).some((s) => daysBetween(s.date, date) <= LONG_BREAK && workingWeight(s.sets) >= now.planned! && read(s, rep_min).reps >= rep_min)
    if (managed && !again) {
      const weight = Math.max(now.weight, lower(now.planned, 0.9, step, 1))
      return { weight_kg: show(weight), reps: rep_min, trend: 'down', reason: `You went lighter last time, so this is a step below ${kg(now.planned)}.` }
    }
    return same(`Building up from the ${kg(now.weight)} you used last time.`, now.reps + 1)
  }
  // Heavier than planned, but too heavy for the rep range
  if (now.planned != null && now.weight > now.planned && now.reps < rep_min) return same('Last time was a bit too heavy. Back to the planned weight.', rep_min, now.planned)

  if (now.short >= 2) {
    if (prev && prev.short >= 2 && prev.weight === now.weight && now.weight > 0) {
      return { weight_kg: show(lower(now.weight, 0.9, step, 1)), reps: rep_min, trend: 'down', reason: 'Two hard sessions in a row. A bit lighter, then build again.' }
    }
    return same('Same target again. Last time fell a little short.')
  }
  if (now.short === 1) return same('One set was short. Same target again.')

  if (timed) {
    const next = clamp(now.reps + 5, rep_min, rep_max)
    return { weight_kg: null, reps: next, trend: next > now.reps ? 'up' : 'same', reason: next > now.reps ? '5 seconds longer than last time.' : 'You are at the top. Try a harder version.' }
  }
  const bigJump = now.weight > 0 && step / now.weight > 0.1
  if (now.reps >= rep_max || (now.effort === 2 && !bigJump)) {
    return { weight_kg: now.weight + step, reps: rep_min, trend: 'up', reason: now.reps >= rep_max ? `You hit ${rep_max} reps. Time to add ${kg(step)}.` : `You had more in you. Adding ${kg(step)}.` }
  }
  const reps = clamp(now.reps + 1, rep_min, rep_max)
  return { weight_kg: show(now.weight), reps, trend: 'up', reason: `Same weight, ${reps} reps instead of ${now.reps}.` }
}

/** Stands in for the last workout before the break, when that history was not imported. */
function oldWeight(logged: Session[], reps: number, weight?: number | null, comebackStart?: string | null): Session[] {
  if (!weight || !comebackStart) return []
  const date = addDays(comebackStart, -LONG_BREAK - 7)
  if (logged.some((s) => s.date <= date)) return []
  const set = { weight_kg: weight, reps, planned_weight_kg: null, planned_reps: null, rep_range: null, effort: null } as SetRow
  return [{ date, sets: [set, set] }]
}

/** Finds the latest break and what has happened since. */
function returnRamp(list: Session[], date: string) {
  for (let i = list.length - 1; i >= 0; i--) {
    const gap = daysBetween(list[i].date, i === list.length - 1 ? date : list[i + 1].date)
    if (gap > SHORT_BREAK) return { before: list[i], after: list.slice(i + 1), shares: gap > LONG_BREAK ? [0.8, 0.9, 1] : [0.9, 1] }
  }
  return null
}
