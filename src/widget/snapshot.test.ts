import { describe, expect, it } from 'vitest'
import { BASE_PLAN } from '@/data/basePlan'
import type { Focus, FoodEntry, PlanItem, SetRow, UserSettings, Workout } from '@/data/types'
import { buildSnapshot, sameContent, widgetDay, type WidgetInput } from './snapshot'

/** 2027-01-04 is a Monday, for the upper body. The day after is for the legs. */
const MON = '2027-01-04', TUE = '2027-01-05'
const base = { user_id: 'u', updated_at: '', deleted: false }
const planItems: PlanItem[] = BASE_PLAN.map((p, i) => ({ ...base, ...p, id: `p${i}`, position: i }))
const settings: UserSettings = {
  ...base, id: 'u', display_name: 'SECRET NAME', height_cm: 187, birth_year: 1991, sex: 'male', goal_mode: 'gain', kcal_target: 2500, kcal_target_set_on: null, protein_target_g: 120,
  priority_muscles: [], training_days: [1, 2, 4, 5], day_overrides: {}, comeback_start: null, start_weights: { lat_pulldown: 40 }, weight_steps: {}, videos: {}, theme: 'system',
}
const food = (kcal: number | null, protein_g: number | null, local_date = MON): FoodEntry =>
  ({ ...base, id: `f${kcal}`, local_date, name: 'SECRET FOOD', food_id: null, quantity: 1, kcal, kcal_low: null, kcal_high: null, protein_g, source: 'manual', photo_path: 'SECRET/photo.jpg', eaten_at: null })
const goal: Focus = { ...base, id: 'g', month: '2027-01-01', request_text: 'SECRET REQUEST', muscles: ['abs', 'forearms'], changes: [{ weekday: 1, exercise_id: 'cable_crunch', sets: 3, rep_min: 12, rep_max: 15 }], summary: 'SECRET SUMMARY', status: 'active' }
const workout = (date: string, weekday: number | null): Workout => ({ ...base, id: `w${date}`, local_date: date, plan_weekday: weekday, focus_id: null, source: 'app', note: 'SECRET NOTE', finished_at: null })
const row = (date: string, exercise_id: string, set_no: number, o: Partial<SetRow> = {}): SetRow => ({
  ...base, id: `${date}${exercise_id}${set_no}`, workout_id: `w${date}`, local_date: date, exercise_id, set_no, planned_weight_kg: null, planned_reps: null, weight_kg: 4, reps: 12,
  rep_range: '12-15', effort: null, status: 'done', placeholder: false, done_at: null, ...o })
const input = (o: Partial<WidgetInput> = {}): WidgetInput => ({ planItems, focuses: [], settings, workouts: [], sets: [], entries: [], activities: [], bodyLogs: [], ...o })

describe('widget day', () => {
  it('has exactly the agreed fields and nothing private', () => {
    const days = buildSnapshot(input({ focuses: [goal], workouts: [workout(MON, 1)], sets: [row(MON, 'bench_press', 1)], entries: [food(600, 40)] }), MON)
    expect(Object.keys(days)).toHaveLength(14); expect([Object.keys(days)[0], Object.keys(days)[13]]).toEqual(['2027-01-04', '2027-01-17'])
    for (const d of Object.values(days)) {
      expect(Object.keys(d).sort()).toEqual(['goal', 'kcal_left', 'kcal_target', 'list', 'muscles', 'next', 'protein_left', 'protein_target', 'sets_done', 'sets_planned', 'week_done', 'week_planned', 'workout'])
      expect(Object.keys(d.next ?? { id: '', muscle: '', name: '', target: '' }).sort()).toEqual(['id', 'muscle', 'name', 'target'])
    }
    expect(JSON.stringify(days)).not.toMatch(/SECRET|1991|187/)
    // The database allows 20,000
    expect(JSON.stringify(days).length).toBeLessThan(16_000)
  })
  it('says when training starts, and plans nothing before that', () => {
    const later = { ...settings, comeback_start: '2027-01-11' }
    expect(widgetDay(input({ settings: later }), TUE)).toMatchObject({ workout: 'Starts Monday', next: null, sets_planned: 0, week_planned: 0 })
    expect(widgetDay(input({ settings: { ...later, comeback_start: '2027-02-01' } }), TUE).workout).toBe('Starts 1 February')
    expect(widgetDay(input({ settings: later }), '2027-01-11')).toMatchObject({ week_planned: 4 })
    // A day chosen by hand, or a set that was logged early, is training
    expect(widgetDay(input({ settings: { ...later, day_overrides: { [TUE]: 2 } } }), TUE).sets_planned).toBeGreaterThan(0)
    expect(widgetDay(input({ settings: later, workouts: [workout(TUE, 2)], sets: [row(TUE, 'back_squat', 1)] }), TUE).workout).toBe('Legs')
  })
  it('raises the calorie target on a day with sport, and the day after when food was missing', () => {
    const football = { ...base, id: 'x', local_date: MON, kind: 'football' as const, minutes: 90, km: null, steps: null, kcal: null, source: 'manual' as const }
    const data = input({ activities: [football], bodyLogs: [{ ...base, id: 'b', local_date: MON, weight_kg: 70, waist_cm: null }], entries: [food(2900, 100)] })
    expect(widgetDay(data, MON)).toMatchObject({ kcal_target: 3150, kcal_left: 250 })
    expect(widgetDay(data, '2027-01-05')).toMatchObject({ kcal_target: 2750, kcal_left: 2750 })
    expect(widgetDay(data, '2027-01-06')).toMatchObject({ kcal_target: 2500 })
  })
  it('has nothing next once the workout is finished', () => {
    const sets = [row(MON, 'bench_press', 1)], open = workout(MON, 1)
    expect(widgetDay(input({ workouts: [open], sets }), MON).next).not.toBeNull()
    expect(widgetDay(input({ workouts: [{ ...open, finished_at: '2027-01-04T10:00:00Z' }], sets }), MON)).toMatchObject({ next: null, sets_done: 1, sets_planned: 19 })
  })
  it('counts sets and points at the first open exercise', () => {
    const fresh = widgetDay(input(), MON)
    expect(fresh).toMatchObject({ workout: 'Upper body', muscles: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps'], sets_done: 0, sets_planned: 19, goal: null, week_done: 0, week_planned: 4 })
    const sets = [...[1, 2, 3].map((n) => row(MON, 'bench_press', n, { weight_kg: 60, reps: 6, rep_range: '6-8' })), row(MON, 'bench_press', 4, { status: 'skipped', reps: null })]
    const now = widgetDay(input({ workouts: [workout(MON, 1)], sets }), MON)
    expect(now).toMatchObject({ sets_done: 3, sets_planned: 19, next: { name: 'Lat pulldown', target: '40 kg x 8' }, week_done: 1 })
  })
  it('has no next exercise once every set is logged', () => {
    const plan = planItems.filter((p) => p.weekday === 1 && p.exercise_id === 'pushdown')
    expect(widgetDay(input({ planItems: plan, workouts: [workout(MON, 1)], sets: [1, 2, 3].map((n) => row(MON, 'pushdown', n)) }), MON)).toMatchObject({ next: null, sets_done: 3, sets_planned: 3 })
  })
  it('shows a rest day', () => {
    expect(widgetDay(input(), '2027-01-10')).toMatchObject({ workout: 'Rest day', muscles: [], next: null, sets_done: 0, sets_planned: 0 })
  })
  it('works out what is left to eat, below zero when over, null without a target', () => {
    expect(widgetDay(input({ entries: [food(600.4, 40), food(null, null), food(900, 90, '2027-01-03')] }), MON)).toMatchObject({ kcal_left: 1900, protein_left: 80, kcal_target: 2500, protein_target: 120 })
    expect(widgetDay(input({ entries: [food(2700, 135)] }), MON)).toMatchObject({ kcal_left: -200, protein_left: -15 })
    expect(widgetDay(input({ settings: { ...settings, kcal_target: null, protein_target_g: null } }), MON)).toMatchObject({ kcal_left: null, protein_left: null, kcal_target: null, protein_target: null })
  })
  it('names the goal by muscle, only in its month', () => {
    expect(widgetDay(input({ focuses: [goal] }), MON)).toMatchObject({ goal: 'Abs and forearms', sets_planned: 22 })
    expect(widgetDay(input({ focuses: [goal] }), '2027-02-02').goal).toBeNull()
  })
  it('counts the week of each day, not of today', () => {
    const o = input({ workouts: [workout('2027-01-04', 1), workout(TUE, 2)], sets: [row('2027-01-04', 'bench_press', 1), row(TUE, 'back_squat', 1), row(TUE, 'back_squat', 2), row('2027-01-06', 'plank', 1, { status: 'skipped' })] })
    const days = buildSnapshot(o, TUE)
    expect(days['2027-01-10'].week_done).toBe(2)
    expect(days['2027-01-11'].week_done).toBe(0)
  })
})

describe('comparing with the saved copy', () => {
  it('ignores key order, as the database changes it', () => {
    const days = buildSnapshot(input({ focuses: [goal] }), TUE)
    const flip = (v: unknown): unknown => (Array.isArray(v) ? v.map(flip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, flip(x)])) : v)
    expect(JSON.stringify(flip(days))).not.toBe(JSON.stringify(days))
    expect(sameContent(flip(days), days)).toBe(true)
  })
  it.each([[{ a: 1 }, { a: 2 }], [{ a: null }, {}], [{ a: undefined }, { b: undefined }], [[1, 2], [2, 1]], [{ a: null }, { a: 0 }], [[], {}]])('sees a real change', (a, b) => expect(sameContent(a, b)).toBe(false))
})
