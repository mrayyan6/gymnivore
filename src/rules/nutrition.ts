import type { UserSettings } from '@/data/types'
import { addDays } from '@/lib/dates'

export type GoalMode = UserSettings['goal_mode']
export interface Person { sex: 'male' | 'female'; age: number; height_cm: number; weight_kg: number }

/** Every assumption in one place, so it can be changed. */
export const ASSUMPTIONS = {
  /** Normal day without training, as a multiple of resting needs */
  daily: 1.3,
  /** Each week. MET says how hard it is. 1 is rest, which is already counted. Only lifting: other sport is added on the day it is done, so it must not be here too. */
  activities: [{ name: 'lifting', met: 3.5, hours: 4 }],
  gain: 0.1, lose: 0.1, loseMax: 400,
  proteinPerKg: { gain: 1.8, maintain: 1.8, lose: 2.2 } satisfies Record<GoalMode, number>,
}
export type Assumptions = typeof ASSUMPTIONS
/** For someone who only tracks food: no training in the target, and less protein, because nothing has to recover from lifting. */
export const FOOD_ONLY: Assumptions = { ...ASSUMPTIONS, activities: [], proteinPerKg: { gain: 1.6, maintain: 1.2, lose: 1.6 } }
export const assumptionsFor = (s: Pick<UserSettings, 'food_only'>): Assumptions => (s.food_only ? FOOD_ONLY : ASSUMPTIONS)

/** Mifflin St Jeor */
export const restingNeeds = ({ sex, age, height_cm, weight_kg }: Person) => 10 * weight_kg + 6.25 * height_cm - 5 * age + (sex === 'male' ? 5 : -161)

export function dailyNeeds(p: Person, a: Assumptions = ASSUMPTIONS) {
  const weekly = a.activities.reduce((sum, x) => sum + (x.met - 1) * x.hours * p.weight_kg, 0)
  return restingNeeds(p) * a.daily + weekly / 7
}

export interface Suggestion { needs: number; kcal: number; protein_g: number }
export function suggestTargets(p: Person, mode: GoalMode, a: Assumptions = ASSUMPTIONS): Suggestion {
  const needs = dailyNeeds(p, a), resting = restingNeeds(p)
  const wanted = mode === 'gain' ? needs * (1 + a.gain) : mode === 'lose' ? needs - Math.min(needs * a.lose, a.loseMax) : needs
  const rounded = Math.round(wanted / 50) * 50
  return {
    needs: Math.round(needs / 10) * 10,
    kcal: within('kcal_target', rounded < resting ? Math.ceil(resting / 50) * 50 : rounded),
    protein_g: within('protein_target_g', Math.round((p.weight_kg * a.proteinPerKg[mode]) / 5) * 5),
  }
}

/** Wanted change in body weight, in percent a week */
const PACE: Record<GoalMode, [number, number]> = { gain: [0.25, 0.5], maintain: [-0.25, 0.25], lose: [-0.75, -0.25] }
const PER_WEEK = 4
/** Eating further from the target than this says nothing about the target itself. */
const NEAR = 0.1

export interface AdjustInput {
  /** Last day of the 14 days */
  date: string
  mode: GoalMode
  target: number
  weights: { date: string; kg: number | null }[]
  /** Total calories of each day with food logged */
  eaten: { date: string; kcal: number }[]
}
export interface Adjustment { change: -200 | -100 | 0 | 100 | 200; reason: string }

/** Compares the average weight of the last 7 days with the 7 days before. Single days never decide. */
export function adjustTarget({ date, mode, target, weights, eaten }: AdjustInput): Adjustment {
  const none = (reason: string): Adjustment => ({ change: 0, reason })
  const middle = addDays(date, -7), start = addDays(date, -14)
  const byDay = new Map(weights.flatMap((w) => (w.kg == null ? [] : [[w.date, w.kg] as const])))
  const week = <T>(days: Iterable<[string, T]>, after: string, until: string) => [...days].filter(([d]) => d > after && d <= until).map(([, v]) => v)
  const before = week(byDay, start, middle), now = week(byDay, middle, date)
  if (before.length < PER_WEEK || now.length < PER_WEEK) return none(`Weigh yourself at least ${PER_WEEK} times a week. So far: ${before.length} last week and ${now.length} this week.`)

  const food = new Map(eaten.map((e) => [e.date, e.kcal]))
  const foodBefore = week(food, start, middle), foodNow = week(food, middle, date)
  if (foodBefore.length < PER_WEEK || foodNow.length < PER_WEEK) return none(`Log your food on at least ${PER_WEEK} days a week, so the target can be checked.`)

  const first = average(before)
  const pace = Math.round(((average(now) - first) / first) * 1000) / 10
  const [low, high] = PACE[mode]
  const moved = pace === 0 ? 'Your weight stayed the same' : `Your weight went ${pace > 0 ? 'up' : 'down'} ${Math.abs(pace)} percent this week`
  if (pace >= low && pace <= high) return none(`${moved}, which fits your goal.`)

  const usual = Math.round(average([...foodBefore, ...foodNow]) / 10) * 10
  if (Math.abs(usual - target) > target * NEAR) return none(`${moved}, but you ate about ${usual} calories a day. Get closer to ${target} first.`)

  const off = pace < low ? low - pace : pace - high
  const eatMore = pace < low
  const pacing = mode === 'maintain' ? 'and you want to keep it steady' : `which is ${(mode === 'gain') === eatMore ? 'slower' : 'faster'} than planned`
  const reason = `${moved}, ${pacing}. Eat a little ${eatMore ? 'more' : 'less'}.`
  if (off > 0.25) return { change: eatMore ? 200 : -200, reason }
  return { change: eatMore ? 100 : -100, reason }
}
const average = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length

/** Same limits as the database, so a typing mistake can never block sync. */
export const LIMITS = {
  height_cm: { min: 100, max: 250, whole: false },
  birth_year: { min: 1920, max: 2015, whole: true },
  kcal_target: { min: 1000, max: 6000, whole: true },
  protein_target_g: { min: 30, max: 400, whole: true },
  weight_kg: { min: 25, max: 350, whole: false },
}
export type Limited = keyof typeof LIMITS
const within = (field: Limited, n: number) => Math.min(LIMITS[field].max, Math.max(LIMITS[field].min, n))

/** Reads a typed number. Empty gives null. Anything outside the limits gives the message to show. */
export function readLimited(text: string, field: Limited): { value: number | null } | { error: string } {
  const { min, max, whole } = LIMITS[field]
  if (!text.trim()) return { value: null }
  const n = Number(text.trim().replace(',', '.'))
  if (!Number.isFinite(n) || n < min || n > max) return { error: `Enter a number from ${min} to ${max}.` }
  return { value: whole ? Math.round(n) : Math.round(n * 10) / 10 }
}
