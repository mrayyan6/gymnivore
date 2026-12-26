import { allExercises, exercise, type Exercise } from '@/data/exercises'
import type { Muscle, PlanItem } from '@/data/types'
import type { NewItem, Numbers } from '@/rules/changes'
import { defaultRange, GOAL_SETS, validRange } from '@/rules/goal'

export { swapped, type NewItem, type Numbers } from '@/rules/changes'
export { listText } from '@/rules/goal'

export const dayItems = (items: PlanItem[], weekday: number) => items.filter((p) => !p.deleted && p.weekday === weekday).sort((a, b) => a.position - b.position)
const numbered = <T extends { position: number }>(list: T[]): T[] => list.map((p, position) => ({ ...p, position }))

/** The whole day in its new order. */
export function moved(day: PlanItem[], id: string, by: -1 | 1): PlanItem[] {
  const from = day.findIndex((p) => p.id === id), to = from + by
  if (from < 0 || to < 0 || to >= day.length) return day
  return numbered(day.with(from, day[to]).with(to, day[from]))
}
/** The whole day with a new exercise at the end. */
export const added = (day: PlanItem[], e: Exercise, weekday: number): (PlanItem | NewItem)[] =>
  numbered([...day, { weekday, position: 0, exercise_id: e.id, sets: GOAL_SETS, ...defaultRange(e) }])

export const validNumbers = (n: Numbers) => Number.isInteger(n.sets) && n.sets >= 1 && n.sets <= 10 && validRange(n)

/** What can be put on a day: this muscle, not there yet, and in the gym unless all are asked for. */
export const choices = (muscle: Muscle, day: PlanItem[], has: (e: Exercise) => boolean, all: boolean) =>
  allExercises().filter((e) => e.muscle === muscle && (all || has(e)) && !day.some((p) => p.exercise_id === e.id))

/** Like "3 x 10 to 12" or "3 x 30 to 60 s" */
export function setsText({ exercise_id, sets, rep_min, rep_max }: Numbers & { exercise_id: string }) {
  const range = rep_min === rep_max ? `${rep_min}` : `${rep_min} to ${rep_max}`
  return `${sets} x ${range}${exercise(exercise_id).kind === 'time' ? ' s' : ''}`
}
export const hoursText = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`)
