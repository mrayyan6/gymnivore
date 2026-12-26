import type { Muscle, SetRow, Workout } from '@/data/types'
import { addDays, daysBetween, monthOf, weekdayOf } from '@/lib/dates'
import { completedPerMuscle, dayPlan } from '@/rules/plan'
import { isDone, planFor, startedOn, type DayData } from './model'

export type DayState = 'done' | 'partly' | 'planned' | 'missed' | 'rest' | 'none'
export interface CalendarDay { date: string; state: DayState; muscles: Muscle[] }

export const nextMonth = (month: string) => monthOf(addDays(month, 31))
export const previousMonth = (month: string) => monthOf(addDays(month, -1))

/** Monday first. null fills the squares before the 1st and after the last day. */
export function monthGrid(month: string): (string | null)[] {
  const before = weekdayOf(month) - 1
  const days = daysBetween(month, nextMonth(month))
  return Array.from({ length: Math.ceil((before + days) / 7) * 7 }, (_, i) => (i < before || i >= before + days ? null : addDays(month, i - before)))
}

/** A workout the user finished still counts as done when a few sets were left out. */
const ENOUGH_WHEN_FINISHED = 0.8

function meetsPlan(data: DayData, workout: Workout, done: SetRow[]): boolean {
  if (workout.source === 'fitnotes' || workout.plan_weekday == null) return true
  const items = planFor(data, workout.plan_weekday).items
  const total = items.reduce((n, i) => n + i.sets, 0)
  const got = items.reduce((n, i) => n + Math.min(i.sets, done.filter((s) => s.exercise_id === i.exercise_id).length), 0)
  return got >= total || (workout.finished_at !== null && got >= total * ENOUGH_WHEN_FINISHED)
}

/** `daySets` and `dayWorkouts` belong to data.date only. */
function dayState(data: DayData, daySets: SetRow[], dayWorkouts: Workout[], today: string, start: string | null): DayState {
  const done = daySets.filter(isDone)
  if (done.length) {
    const used = new Set(done.map((s) => s.workout_id))
    const mine = dayWorkouts.filter((w) => !w.deleted && used.has(w.id))
    const app = mine.filter((w) => w.source === 'app' && w.plan_weekday != null)
    return (app.length ? app : mine).some((w) => meetsPlan(data, w, done)) ? 'done' : 'partly'
  }
  const past = data.date < today
  if (past && (!start || data.date < start)) return 'none'
  if ((start && data.date < start && data.settings.day_overrides[data.date] === undefined) || !dayPlan(data).items.length) return 'rest'
  return past ? 'missed' : 'planned'
}

/** Muscles that were really trained, most sets first. */
export function musclesOf(sets: SetRow[]): Muscle[] {
  return (Object.entries(completedPerMuscle(sets, true)) as [Muscle, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([m]) => m)
}

function byDate<T extends { local_date: string }>(rows: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const r of rows) { const list = out.get(r.local_date); if (list) list.push(r); else out.set(r.local_date, [r]) }
  return out
}

export interface MonthView { days: (CalendarDay | null)[]; workouts: number; sets: number; perMuscle: Record<Muscle, number> }

export function buildMonth(month: string, today: string, data: Omit<DayData, 'date'>): MonthView {
  const until = nextMonth(month)
  const inMonth = <T extends { local_date: string; deleted: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted && r.local_date >= month && r.local_date < until)
  const sets = byDate(inMonth(data.sets))
  const workouts = byDate(inMonth(data.workouts))
  const start = startedOn(data.workouts, data.sets, data.settings.comeback_start)
  const days = monthGrid(month).map((date) => {
    if (!date) return null
    const daySets = sets.get(date) ?? []
    return { date, state: dayState({ ...data, date }, daySets, workouts.get(date) ?? [], today, start), muscles: musclesOf(daySets) }
  })
  const done = [...sets.values()].flat().filter(isDone)
  const perMuscle = { chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0, abs: 0, legs: 0 }
  for (const d of days) for (const m of d?.muscles ?? []) perMuscle[m]++
  return { days, workouts: days.filter((d) => d && (d.state === 'done' || d.state === 'partly')).length, sets: done.length, perMuscle }
}
