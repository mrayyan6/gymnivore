import { BASE_PLAN } from '@/data/basePlan'
import { exercise } from '@/data/exercises'
import { BUILT_IN_FOODS } from '@/data/foods'
import type { Activity, BodyLog, FoodEntry, Row, SetRow, UserSettings, Workout } from '@/data/types'
import { addDays, fromDate, weekdayOf } from '@/lib/dates'
import { groupSessions, nextTarget, rangeKey } from '@/rules/target'

/** Made up history for the demo, so every screen has something to show. The person does not exist. */
type Made<T extends Row> = Omit<T, 'user_id' | 'updated_at' | 'deleted'>
export interface History { settings: Partial<UserSettings>; workouts: Made<Workout>[]; sets: Made<SetRow>[]; entries: Made<FoodEntry>[]; bodyLogs: Made<BodyLog>[]; activities: Made<Activity>[] }

const DAYS = 8 * 7, FOOD_DAYS = 21
const START_WEIGHTS: Record<string, number> = {
  bench_press: 35, lat_pulldown: 35, shoulder_press: 20, cable_row: 35, incline_db_curl: 7.5, pushdown: 20,
  back_squat: 50, romanian_deadlift: 45, leg_extension: 35, leg_curl: 30, calf_raise: 40, leg_press: 90, hip_thrust: 60,
  incline_db_press: 12.5, chest_supported_row: 30, chest_fly: 30, lateral_raise: 5, hammer_curl: 10, overhead_extension: 16,
}
const TRAINING_DAYS = [1, 2, 4, 5]
/** Lifts that got stuck after a few weeks, because nobody improves at everything. */
const STUCK = ['lateral_raise', 'overhead_extension', 'leg_curl', 'romanian_deadlift'], STUCK_AFTER = 21
/** What a rest day shows instead, because an empty Today says nothing about the app. */
const ON_REST_DAYS = 1

/** Always the same numbers for the same day, so a reload never changes the history. */
function dice(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** The local time of a date, as the app stores it */
const at = (date: string, hour: number, minute = 0) => { const d = fromDate(date); d.setHours(hour, minute, 0, 0); return d.toISOString() }

const MEALS: { hour: number; foods: [id: string, portions: number][] }[][] = [
  [{ hour: 8, foods: [['oats', 1.5], ['low_fat_milk', 1], ['banana', 1]] }, { hour: 13, foods: [['chicken_breast', 1], ['white_rice', 1.5], ['broccoli', 1]] }, { hour: 17, foods: [['greek_yoghurt', 1], ['almonds', 1]] }, { hour: 20, foods: [['salmon', 1.5], ['potato', 2], ['olive_oil', 1]] }],
  [{ hour: 8, foods: [['boiled_egg', 2], ['brown_bread', 2], ['orange', 1]] }, { hour: 13, foods: [['burrito', 1]] }, { hour: 17, foods: [['whey', 1], ['banana', 1]] }, { hour: 20, foods: [['pasta', 2], ['beef_mince', 1], ['cheddar', 1]] }],
  [{ hour: 8, foods: [['granola', 1], ['greek_yoghurt', 1], ['blueberries', 1]] }, { hour: 13, foods: [['club_sandwich', 1], ['apple', 1]] }, { hour: 17, foods: [['whey', 1], ['peanut_butter', 1]] }, { hour: 20, foods: [['chicken_curry', 1.5], ['white_rice', 1.5]] }],
]

export function buildHistory(today: string, id: (key: string) => string): History {
  const roll = dice(20_240_501), start = addDays(today, -DAYS)
  const workouts: History['workouts'] = [], sets: SetRow[] = []

  for (let date = start; date <= today; date = addDays(date, 1)) {
    const usual = TRAINING_DAYS.includes(weekdayOf(date)), weekday = usual ? weekdayOf(date) : date === today ? ON_REST_DAYS : 0
    if (!weekday) continue
    const now = date === today, workout_id = id(`workout:${date}`)
    workouts.push({ id: workout_id, local_date: date, plan_weekday: weekday, focus_id: null, source: 'app', note: '', finished_at: now ? null : at(date, 19) })
    // Today is half done: two exercises are finished and the third one is started.
    const items = BASE_PLAN.filter((p) => p.weekday === weekday).slice(0, now ? 3 : undefined)
    items.forEach((item, position) => {
      const ex = exercise(item.exercise_id), { rep_min, rep_max } = item
      const target = nextTarget({ exercise: ex, rep_min, rep_max, sessions: groupSessions(sets.filter((s) => s.exercise_id === ex.id)), date, startWeight: START_WEIGHTS[ex.id] })
      const stuck = STUCK.includes(ex.id) && date >= addDays(start, STUCK_AFTER)
      const count = now && position === 2 ? 1 : item.sets, tired = roll()
      for (let no = 1; no <= count; no++) {
        const reps = Math.max(1, target.reps - (!now && no > item.sets - (stuck ? 2 : 1) && (stuck || tired < 0.22) ? 1 : 0))
        sets.push({
          id: id(`set:${date}:${ex.id}:${no}`), user_id: '', updated_at: '', deleted: false, workout_id, local_date: date, exercise_id: ex.id, set_no: no,
          planned_weight_kg: target.weight_kg, planned_reps: target.reps, weight_kg: target.weight_kg, reps, rep_range: rangeKey(rep_min, rep_max),
          effort: no === count && tired > 0.85 && !now ? 2 : null, status: reps === target.reps ? 'done' : 'changed', placeholder: false, done_at: at(date, now ? 0 : 18, position * 8 + no * 2),
        })
      }
    })
  }

  const entries: History['entries'] = []
  for (let back = FOOD_DAYS; back >= 0; back--) {
    const date = addDays(today, -back), day = MEALS[back % MEALS.length]
    // Today still has dinner open, so there is something left to eat.
    for (const { hour, foods } of day.slice(0, back ? undefined : 2)) for (const [foodId, quantity] of foods) {
      const food = BUILT_IN_FOODS.find((f) => f.id === foodId)
      if (!food) throw new Error(`Unknown food ${foodId}`)
      const of = (per100: number) => Math.round((per100 * food.grams * quantity) / 100)
      entries.push({ id: id(`food:${date}:${hour}:${foodId}`), local_date: date, name: food.name, food_id: null, quantity, kcal: of(food.kcal), kcal_low: null, kcal_high: null, protein_g: of(food.protein), carbs_g: of(food.carbs), fat_g: of(food.fat), source: 'saved', photo_path: null, eaten_at: at(date, hour) })
    }
  }
  entries.push({ id: id(`food:${today}:photo`), local_date: today, name: 'Cappuccino and a cookie', food_id: null, quantity: 1, kcal: 240, kcal_low: 190, kcal_high: 310, protein_g: 7, carbs_g: 29, fat_g: 11, source: 'photo', photo_path: null, eaten_at: at(today, 11) })

  const bodyLogs: History['bodyLogs'] = [], activities: History['activities'] = []
  for (let back = DAYS; back >= 0; back--) {
    const date = addDays(today, -back)
    if (back % 7 !== 3) bodyLogs.push({ id: id(`body:${date}`), local_date: date, weight_kg: Math.round((62.8 - back * 0.028 + (roll() - 0.5) * 0.5) * 10) / 10, waist_cm: null })
    if (back <= FOOD_DAYS) activities.push({ id: id(`steps:${date}`), local_date: date, kind: 'steps', minutes: null, km: null, steps: Math.round(back ? 5200 + roll() * 4200 : 4310), kcal: null, source: 'health' })
    if (back <= FOOD_DAYS && weekdayOf(date) === 6) activities.push({ id: id(`cycle:${date}`), local_date: date, kind: 'cycle', minutes: 45, km: 14, steps: null, kcal: null, source: 'manual' })
  }

  return {
    settings: {
      display_name: 'Sam', height_cm: 168, birth_year: 1994, sex: 'female', goal_mode: 'gain', kcal_target: 2050, kcal_target_set_on: addDays(today, -30), protein_target_g: 115,
      priority_muscles: ['back', 'legs'], training_days: TRAINING_DAYS, start_weights: START_WEIGHTS, theme: 'dark',
      day_overrides: TRAINING_DAYS.includes(weekdayOf(today)) ? {} : { [today]: ON_REST_DAYS },
    },
    workouts, sets: sets.map(({ user_id: _user, updated_at: _at, deleted: _gone, ...row }) => row), entries, bodyLogs, activities,
  }
}
