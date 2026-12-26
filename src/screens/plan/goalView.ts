import { MUSCLES } from '@/data/exercises'
import type { Focus, Muscle, PlanItem, UserSettings } from '@/data/types'
import { addDays, formatDate, monthOf, today } from '@/lib/dates'
import { trained } from '@/rules/changes'
import { addedIn, minutesFor, shortened, type GoalChange } from '@/rules/goal'
import { setsPerMuscle } from '@/rules/plan'

export interface Effect {
  muscles: { muscle: Muscle; before: number; after: number }[]
  days: { weekday: number; before: number; after: number }[]
  week: { before: number; after: number }
}
type Item = Pick<PlanItem, 'weekday' | 'exercise_id' | 'sets'>
/** One normal week next to the changed one. Only muscles and days that differ are listed. */
export function effectBetween(before: Item[], after: Item[]): Effect {
  const was = setsPerMuscle(before, true), now = setsPerMuscle(after, true)
  const on = (list: Item[], d: number) => list.filter((i) => i.weekday === d)
  const work = (list: Item[]) => list.map((i) => `${i.exercise_id} ${i.sets}`).sort().join()
  const sets = (list: Item[]) => list.reduce((n, i) => n + i.sets, 0)
  return {
    muscles: MUSCLES.filter((m) => now[m.id] !== was[m.id]).map((m) => ({ muscle: m.id, before: was[m.id], after: now[m.id] })),
    days: [1, 2, 3, 4, 5, 6, 7].filter((d) => work(on(before, d)) !== work(on(after, d))).map((d) => ({ weekday: d, before: minutesFor(on(before, d)), after: minutesFor(on(after, d)) })),
    week: { before: sets(before), after: sets(after) },
  }
}
/** What a goal does to one full week, next to the normal week. */
export function goalEffect(changes: GoalChange[], planItems: PlanItem[], trainingDays: number[]): Effect {
  const normal = trained(planItems, trainingDays)
  return effectBetween(normal, [...shortened(normal, changes), ...addedIn(changes).filter((c) => trainingDays.includes(c.weekday))])
}

export const absNote = (mode: UserSettings['goal_mode']) =>
  mode === 'lose'
    ? 'This does not change your calories. Visible abs depend mostly on body fat, and your fat loss target already covers that.'
    : `Your calories are not cut, because your goal is ${mode === 'gain' ? 'more muscle' : 'to keep your weight'}. Visible abs depend mostly on body fat, so this makes them stronger but may not make them show more.`

export const monthName = (month: string) => formatDate(month, { month: 'long' })
export const activeIn = (focuses: Focus[], month: string) => focuses.filter((f) => !f.deleted && f.status === 'active' && f.month === month)

type NewFocus = Omit<Focus, 'id' | 'user_id' | 'updated_at' | 'deleted'>
/** The new goal together with the old ones it replaces, saved in one go. */
export const replaceGoal = (focuses: Focus[], goal: Omit<NewFocus, 'status'>): (Focus | NewFocus)[] =>
  [...activeIn(focuses, goal.month).map((f): Focus => ({ ...f, status: 'cancelled' })), { ...goal, status: 'active' }]

/** This month and the next one, without months in which a goal would add nothing because of the easier weeks. */
export function goalMonths({ comeback_start }: Pick<UserSettings, 'comeback_start'>, date = today()): string[] {
  const from = comeback_start && addDays(comeback_start, 14) > date ? addDays(comeback_start, 14) : date
  return [monthOf(from), monthOf(addDays(monthOf(from), 31))]
}
