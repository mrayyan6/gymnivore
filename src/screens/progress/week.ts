import { DAY_NAMES } from '@/data/basePlan'
import type { Activity, BodyLog, FoodEntry, SetRow, UserSettings, Workout } from '@/data/types'
import { addDays } from '@/lib/dates'
import { dayTarget } from '@/rules/activity'
import { isDone } from '@/screens/day/model'
import { dayTotals, entriesOn } from '@/screens/food/logic'

export interface WeekInput { entries: FoodEntry[]; settings: UserSettings; activities: Activity[]; bodyLogs: BodyLog[]; workouts: Workout[]; sets: SetRow[] }
export interface WeekDay extends ReturnType<typeof dayTotals> {
  date: string; logged: boolean
  /** With what was added for moving. Old targets are not kept, so this always starts from the target of now. */
  target: number | null
  workout: string | null; sets: number; moves: Activity[]
}
export interface Week {
  days: WeekDay[]
  /** Only full days with food logged count, so today is not in it. null when there are none. */
  average: { days: number; kcal: number; protein: number; /** null when a day has foods without them */ carbs: number | null; fat: number | null } | null
  workouts: number; sets: number
}

export function buildWeek(monday: string, today: string, input: WeekInput): Week {
  const days = Array.from({ length: 7 }, (_, i): WeekDay => {
    const date = addDays(monday, i), list = entriesOn(input.entries, date)
    const sets = input.sets.filter((s) => s.local_date === date && isDone(s)).length
    const plan = input.workouts.find((w) => w.local_date === date && w.plan_weekday)?.plan_weekday
    return {
      ...dayTotals(list), date, logged: list.some((e) => e.kcal !== null), target: dayTarget(date, input)?.total ?? null,
      workout: sets ? (plan ? DAY_NAMES[plan] : 'Workout') : null, sets, moves: input.activities.filter((a) => a.local_date === date),
    }
  })
  const full = days.filter((d) => d.logged && d.date < today), known = full.filter((d) => !d.partly)
  const mean = (from: WeekDay[], pick: (d: WeekDay) => number) => from.reduce((n, d) => n + pick(d), 0) / from.length
  return {
    days, workouts: days.filter((d) => d.workout).length, sets: days.reduce((n, d) => n + d.sets, 0),
    average: full.length ? { days: full.length, kcal: mean(full, (d) => d.kcal), protein: mean(full, (d) => d.protein), carbs: known.length ? mean(known, (d) => d.carbs) : null, fat: known.length ? mean(known, (d) => d.fat) : null } : null,
  }
}
