import { exercise, MUSCLES, type Exercise } from '@/data/exercises'
import type { Muscle, SetRow } from '@/data/types'
import { addDays, weekdayOf } from '@/lib/dates'
import { completedPerMuscle, dayPlan, setsPerMuscle, type PlanInput } from '@/rules/plan'
import { groupSessions, workingWeight, type Session } from '@/rules/target'
import { recentRun, strength, verdict, type Verdict } from '@/rules/verdict'

export interface Point { date: string; value: number }
export interface Lift {
  exercise: Exercise
  /** Oldest first */
  sessions: Session[]
  strength: Point[]
  /** null when no weight is used */
  working: Point[] | null
  verdict: Verdict
  /** The verdict only looks at sessions after a break */
  sinceBreak: boolean
  lastDate: string
}

export const round = (n: number, digits = 1) => Number(n.toFixed(digits))

/** The same rule the verdict uses: a break is more than 28 days. */
export const isBreak = (from: string, to: string) => recentRun([{ date: from, sets: [] }, { date: to, sets: [] }]).length === 1
/** Cuts a series at every break, so a chart never draws a line through time off. */
export function splitAtBreaks<T extends { date: string }>(points: T[]): T[][] {
  const runs: T[][] = []
  points.forEach((p, i) => { if (i === 0 || isBreak(points[i - 1].date, p.date)) runs.push([p]); else runs[runs.length - 1].push(p) })
  return runs
}

export function buildLift(id: string, sets: SetRow[]): Lift | null {
  const e = exercise(id), sessions = groupSessions(sets)
  if (!sessions.length) return null
  const v = verdict(sessions, e.kind), first = sessions.length - v.sessions
  const working = sessions.map((s) => ({ date: s.date, value: workingWeight(s.sets) }))
  return {
    exercise: e, sessions, verdict: v, lastDate: sessions[sessions.length - 1].date,
    strength: sessions.map((s) => ({ date: s.date, value: round(strength(s, e.kind)) })),
    working: e.kind !== 'time' && working.some((p) => p.value > 0) ? working : null,
    sinceBreak: first > 0 && isBreak(sessions[first - 1].date, sessions[first].date),
  }
}

export interface LiftList { groups: { muscle: Muscle; lifts: Lift[] }[]; all: Lift[]; notShown: string[] }
/** Lifts grouped by muscle, priority muscles first, latest trained first inside a group. */
export function buildLifts(sets: SetRow[], priority: Muscle[]): LiftList {
  const byExercise = new Map<string, SetRow[]>()
  for (const s of sets) if (!s.deleted && s.status !== 'skipped') byExercise.set(s.exercise_id, [...(byExercise.get(s.exercise_id) ?? []), s])
  const all: Lift[] = [], notShown: string[] = []
  for (const [id, list] of byExercise) { const lift = buildLift(id, list); if (lift) all.push(lift); else notShown.push(exercise(id).name) }
  all.sort((a, b) => b.lastDate.localeCompare(a.lastDate) || a.exercise.name.localeCompare(b.exercise.name))
  const groups = muscleOrder(priority).map((muscle) => ({ muscle, lifts: all.filter((l) => l.exercise.muscle === muscle) })).filter((g) => g.lifts.length)
  return { groups, all, notShown }
}
export const muscleOrder = (priority: Muscle[]): Muscle[] => [...new Set([...priority, ...MUSCLES.map((m) => m.id)])]

export function countVerdicts(lifts: Lift[]): Record<Verdict['kind'], number> {
  const out = { improving: 0, flat: 0, dropping: 0, early: 0 }
  for (const l of lifts) out[l.verdict.kind]++
  return out
}

export const VERDICT_LABEL: Record<Verdict['kind'], string> = { improving: 'Improving', flat: 'Flat', dropping: 'Dropping', early: 'Still early' }
export function verdictReason({ verdict: v, sinceBreak }: Pick<Lift, 'verdict' | 'sinceBreak'>): string {
  const since = sinceBreak ? ' since your break' : ''
  if (v.kind === 'early') return `${v.sessions} of ${v.needed} sessions so far${since}.`
  const over = `over your last ${v.sessions} sessions${since}`
  const rate = `${v.percent > 0 ? 'up' : 'down'} ${Math.abs(v.percent)} percent every 4 weeks`
  if (v.kind !== 'flat') return `Going ${rate}, ${over}.`
  return v.percent === 0 ? `No change ${over}.` : `About level ${over} (${rate}).`
}

/** "40 kg x 10, 10, 10" or "16 kg x 10; 20 kg x 10, 9" */
export function describeSets(sets: Pick<SetRow, 'weight_kg' | 'reps'>[], kind: Exercise['kind']): string {
  if (kind === 'time') return `${sets.map((s) => s.reps ?? 0).join(', ')} seconds`
  const groups: { weight: number; reps: number[] }[] = []
  for (const s of sets) {
    const weight = s.weight_kg ?? 0, last = groups.at(-1)
    if (last?.weight === weight) last.reps.push(s.reps ?? 0)
    else groups.push({ weight, reps: [s.reps ?? 0] })
  }
  return groups.map((g) => (g.weight ? `${round(g.weight, 2)} kg x ${g.reps.join(', ')}` : `${g.reps.join(', ')} reps`)).join('; ')
}

/** The one number that sums up the last session. */
export function headline(lift: Lift): { value: number; unit: string } {
  const last = lift.sessions[lift.sessions.length - 1], best = Math.max(...last.sets.map((s) => s.reps ?? 0)), weight = workingWeight(last.sets)
  if (lift.exercise.kind === 'time') return { value: best, unit: 's' }
  return weight ? { value: round(weight, 2), unit: 'kg' } : { value: best, unit: 'reps' }
}

export interface MuscleWeek { muscle: Muscle; done: number; planned: number }
/** Direct sets done this week against the plan for the whole week, Monday to Sunday. Days before the first training day are not planned. */
export function weekPerMuscle({ sets, priority, start, ...input }: PlanInput & { sets: SetRow[]; priority: Muscle[]; start?: string | null }): MuscleWeek[] {
  const monday = mondayOf(input.date), days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const planned = setsPerMuscle(days.flatMap((date) => (start && date < start && input.settings.day_overrides[date] === undefined ? [] : dayPlan({ ...input, date }).items)), true)
  const done = completedPerMuscle(sets.filter((s) => s.local_date >= monday && s.local_date <= days[6]), true)
  return muscleOrder(priority).map((muscle) => ({ muscle, done: done[muscle], planned: planned[muscle] })).filter((m) => m.done || m.planned)
}
export const mondayOf = (date: string) => addDays(date, 1 - weekdayOf(date))
