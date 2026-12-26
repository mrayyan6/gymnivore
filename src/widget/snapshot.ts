import { DAY_NAMES, WEEKDAYS } from '@/data/basePlan'
import { muscleLabel } from '@/data/exercises'
import type { Activity, BodyLog, FoodEntry, Muscle } from '@/data/types'
import { addDays, daysBetween, formatDate, weekdayOf } from '@/lib/dates'
import { dayTarget } from '@/rules/activity'
import { activeFocus, dayPlan } from '@/rules/plan'
import { buildDay, doneValues, isDone, isFinished, startedOn, tally, type DayData } from '@/screens/day/model'
import { amount } from '@/screens/day/text'
import { dayTotals, entriesOn } from '@/screens/food/logic'
import { mondayOf } from '@/screens/progress/data'

/** Everything the widget can see about one day. Add nothing private here: this leaves the login behind. */
export interface WidgetDay {
  workout: string
  /** Names of the muscle groups, in the order of the day page */
  muscles: string[]
  /** The first exercise with an open set. null when nothing is left. */
  next: { name: string; target: string; /** For the picture and the colour. May be missing. */ id?: string; muscle?: Muscle } | null
  /** All exercises of the day, for a tall widget. May be missing. */
  list?: { name: string; target: string; muscle: Muscle; done: boolean }[]
  sets_done: number
  sets_planned: number
  /** null without a target. Below zero means over the target. */
  kcal_left: number | null
  protein_left: number | null
  /** The targets, for the bars. May be missing. */
  kcal_target?: number | null
  protein_target?: number | null
  /** Muscles of this month's goal. Never the text the user typed. */
  goal: string | null
  week_done: number
  week_planned: number
}
export type WidgetInput = Omit<DayData, 'date'> & { entries: FoodEntry[]; activities: Activity[]; bodyLogs: BodyLog[] }

/** Two weeks, so the reminders keep working when the app stays closed for a while */
export const DAYS_AHEAD = 14

/** Days with at least one set done, and days with a plan, from Monday to Sunday. */
function weekCount(input: WidgetInput, date: string) {
  const start = startedOn(input.workouts, input.sets, input.settings.comeback_start)
  const days = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(date), i))
  const trained = new Set(input.sets.filter(isDone).map((s) => s.local_date))
  return { week_done: days.filter((d) => trained.has(d)).length, week_planned: days.filter((d) => (!start || d >= start || input.settings.day_overrides[d] !== undefined) && dayPlan({ ...input, date: d }).items.length > 0).length }
}

/** "Abs and forearms" */
const goalText = (muscles: Muscle[]) => { const names = muscles.map(muscleLabel).join(' and '); return names.slice(0, 1) + names.slice(1).toLowerCase() }
const left = (target: number | null, eaten: number) => (target === null ? null : Math.round(target) - Math.round(eaten))
const whole = (target: number | null) => (target === null ? null : Math.round(target))

const LIST_MAX = 9
/** "Starts Monday", or with the date when it is more than a week away */
export const startText = (start: string, date: string) => `Starts ${daysBetween(date, start) < 7 ? WEEKDAYS[weekdayOf(start)] : formatDate(start, { day: 'numeric', month: 'long' })}`

export function widgetDay(input: WidgetInput, date: string): WidgetDay {
  // Built as if this date is today, because the widget shows it on that day.
  const { plan, groups, workouts, starts } = buildDay({ ...input, date }, date)
  const all = groups.flatMap((g) => g.entries)
  const open = isFinished(workouts) ? undefined : all.find((e) => e.slots.some((s) => !s.row))
  const value = open && doneValues(open)
  const totals = tally(all), eaten = dayTotals(entriesOn(input.entries, date))
  // With sport today, or missed food from yesterday
  const kcal = dayTarget(date, input)?.total ?? null
  return {
    workout: !all.length ? (starts ? startText(starts, date) : 'Rest day') : plan.weekday ? DAY_NAMES[plan.weekday] : 'Extra exercises',
    muscles: groups.map((g) => muscleLabel(g.muscle)),
    next: open && value ? { id: open.exercise.id, muscle: open.exercise.muscle, name: open.exercise.name, target: amount(open.exercise, value.weight, value.reps) } : null,
    list: all.slice(0, LIST_MAX).map((e) => { const v = doneValues(e); return { name: e.exercise.name, target: amount(e.exercise, v.weight, v.reps), muscle: e.exercise.muscle, done: e.slots.length > 0 && e.slots.every((s) => s.row) } }),
    sets_done: totals.done, sets_planned: totals.planned,
    kcal_left: left(kcal, eaten.kcal), protein_left: left(input.settings.protein_target_g, eaten.protein),
    kcal_target: whole(kcal), protein_target: whole(input.settings.protein_target_g),
    goal: goalText(activeFocus(input.focuses, date)?.muscles ?? []) || null, ...weekCount(input, date),
  }
}

/** Today and the days after it, so the widget still has something to show when the app stays closed. */
export const buildSnapshot = (input: WidgetInput, today: string): Record<string, WidgetDay> =>
  Object.fromEntries(Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).map((d) => [d, widgetDay(input, d)]))

/** The database gives keys back in its own order, so order must not count as a change. */
export function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false
  const x = Object.entries(a), y = new Map(Object.entries(b))
  return x.length === y.size && x.every(([key, value]) => y.has(key) && sameContent(value, y.get(key)))
}
