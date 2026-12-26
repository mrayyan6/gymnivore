import { exercise } from '@/data/exercises'
import type { Focus, Muscle, PlanItem, SetRow, UserSettings, Workout } from '@/data/types'
import { addDays, daysBetween, monthOf, weekdayOf } from '@/lib/dates'

export interface DayItem { exercise_id: string; sets: number; rep_min: number; rep_max: number; from: 'plan' | 'goal' }
export interface DayPlan {
  /** Which plan day this is, 1 to 7. 0 means rest. */
  weekday: number
  items: DayItem[]
  /** 1 or 2 during the two easier weeks after a break */
  easyWeek: 1 | 2 | null
}
type PlanSettings = Pick<UserSettings, 'training_days' | 'day_overrides' | 'comeback_start'>
export interface PlanInput { date: string; planItems: PlanItem[]; focuses: Focus[]; settings: PlanSettings }

export function dayPlan({ date, planItems, focuses, settings }: PlanInput): DayPlan {
  const own = weekdayOf(date)
  const weekday = settings.day_overrides[date] ?? (settings.training_days.includes(own) ? own : 0)
  const since = settings.comeback_start ? daysBetween(settings.comeback_start, date) : -1
  const easyWeek = since >= 0 && since < 7 ? 1 : since >= 7 && since < 14 ? 2 : null
  if (!weekday) return { weekday: 0, items: [], easyWeek }
  const items: DayItem[] = planItems.filter((p) => !p.deleted && p.weekday === weekday).sort((a, b) => a.position - b.position)
    .map((p) => ({ exercise_id: p.exercise_id, sets: p.sets, rep_min: p.rep_min, rep_max: p.rep_max, from: 'plan' }))
  if (easyWeek) return { weekday, easyWeek, items: items.map((i) => ({ ...i, sets: Math.max(1, Math.ceil((i.sets * 2) / 3)) })) }
  const goal = activeFocus(focuses, date)
  for (const c of goal?.changes ?? []) {
    if (c.weekday !== weekday) continue
    const planned = items.find((i) => i.exercise_id === c.exercise_id)
    if (c.cut) { if (planned && c.sets < planned.sets) planned.sets = c.sets; continue }
    if (planned) continue
    items.push({ exercise_id: c.exercise_id, sets: c.sets, rep_min: c.rep_min, rep_max: c.rep_max, from: 'goal' })
  }
  return { weekday, items, easyWeek }
}

export const activeFocus = (focuses: Focus[], date: string) => focuses.find((f) => !f.deleted && f.status === 'active' && f.month === monthOf(date)) ?? null

/** Sets per muscle. A direct set counts 1, a helping muscle 0.5. */
export function setsPerMuscle(items: { exercise_id: string; sets: number }[], directOnly = false): Record<Muscle, number> {
  const out = { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0, abs: 0, legs: 0 }
  for (const i of items) for (const [m, share] of Object.entries(exercise(i.exercise_id).works) as [Muscle, number][]) if (!directOnly || share === 1) out[m] += share * i.sets
  return out
}
export const completedPerMuscle = (sets: SetRow[], directOnly = false) =>
  setsPerMuscle(sets.filter((s) => !s.deleted && s.status !== 'skipped').map((s) => ({ exercise_id: s.exercise_id, sets: 1 })), directOnly)

export interface Missed { date: string; weekday: number }
/** Workouts from the last 7 days that were not done, most useful first. */
export function missedWorkouts(input: PlanInput & { workouts: Workout[]; sets: SetRow[]; startedOn: string; priority?: Muscle[] }): Missed[] {
  const { date, workouts, sets, startedOn } = input
  const from = addDays(date, -7)
  const recent = sets.filter((s) => s.local_date >= from && s.local_date <= date)
  const doneIds = new Set(recent.filter((s) => !s.deleted && s.status !== 'skipped').map((s) => s.workout_id))
  const doneDays = workouts.filter((w) => !w.deleted && w.local_date >= from && w.local_date <= date && doneIds.has(w.id))
  const todayPlan = dayPlan(input).weekday
  const done = completedPerMuscle(recent)
  const missed: (Missed & { score: number })[] = []
  for (let d = from; d < date; d = addDays(d, 1)) {
    if (d < startedOn) continue
    const plan = dayPlan({ ...input, date: d })
    if (!plan.items.length || plan.weekday === todayPlan) continue
    if (doneDays.some((w) => w.local_date === d || (w.plan_weekday === plan.weekday && w.local_date >= d))) continue
    const wants = setsPerMuscle(plan.items)
    const focus = [...(input.priority ?? []), ...(activeFocus(input.focuses, date)?.muscles ?? [])]
    const score = (Object.entries(wants) as [Muscle, number][]).reduce((sum, [m, n]) => sum + Math.max(0, n - done[m] / 3) * (focus.includes(m) ? 1.5 : 1), 0)
    missed.push({ date: d, weekday: plan.weekday, score })
  }
  return missed.sort((a, b) => b.score - a.score).map(({ date, weekday }) => ({ date, weekday }))
}
