import { describe, expect, it } from 'vitest'
import { BASE_PLAN } from '@/data/basePlan'
import type { PlanItem, SetRow } from '@/data/types'
import { addDays } from '@/lib/dates'
import { buildLift, buildLifts, countVerdicts, describeSets, headline, mondayOf, splitAtBreaks, verdictReason, weekPerMuscle } from './data'
import { datePositions, nearest, niceTicks, shortDate, yRange } from './scale'

const base = { user_id: 'u', updated_at: '', deleted: false }
let id = 0
const day = (exercise_id: string, date: string, weight_kg: number | null, reps: number, o: Partial<SetRow> = {}, n = 3): SetRow[] =>
  Array.from({ length: n }, (_, i) => ({ ...base, id: String(id++), workout_id: date, local_date: date, exercise_id, set_no: i + 1, planned_weight_kg: null, planned_reps: null, weight_kg, reps, rep_range: null, effort: null, status: 'done', placeholder: false, done_at: null, ...o }))
const weeks = (exercise_id: string, from: string, n: number, weight: (i: number) => number) => Array.from({ length: n }, (_, i) => day(exercise_id, addDays(from, i * 7), weight(i), 10)).flat()

describe('lifts', () => {
  it('cuts a series only at breaks of more than 28 days', () => {
    const dates = ['2026-01-01', '2026-01-29', '2026-02-27', '2026-02-28'].map((date) => ({ date }))
    expect(splitAtBreaks(dates).map((r) => r.length)).toEqual([2, 2])
    expect(splitAtBreaks([])).toEqual([])
  })
  it('shapes strength and working weight', () => {
    const lift = buildLift('lat_pulldown', [...day('lat_pulldown', '2026-01-05', 30, 10), ...day('lat_pulldown', '2026-01-12', 30, 1)])!
    expect(lift.strength).toEqual([{ date: '2026-01-05', value: 40 }, { date: '2026-01-12', value: 30 }])
    expect(lift.working?.map((p) => p.value)).toEqual([30, 30])
    expect(headline(lift)).toEqual({ value: 30, unit: 'kg' })
  })
  it('has no weight view for timed or unweighted work', () => {
    const plank = buildLift('plank', day('plank', '2026-01-05', null, 60))!, bug = buildLift('dead_bug', day('dead_bug', '2026-01-05', null, 12))!
    expect([plank.working, bug.working]).toEqual([null, null])
    expect([headline(plank), headline(bug)]).toEqual([{ value: 60, unit: 's' }, { value: 12, unit: 'reps' }])
  })
  it('puts priority muscles first and names lifts it cannot show', () => {
    const { groups, all, notShown } = buildLifts([
      ...day('leg_press', '2026-01-05', 45, 8), ...day('bench_press', '2026-01-05', 40, 5), ...day('lat_pulldown', '2026-01-05', 40, 10), ...day('chest_fly', '2026-01-09', 40, 10),
      ...day('cable_crunch', '2026-01-05', 1, 10, { placeholder: true }), ...day('plank', '2026-01-05', null, 0, { status: 'skipped' }),
    ], ['back', 'chest'])
    expect(groups.map((g) => [g.muscle, g.lifts.map((l) => l.exercise.id)])).toEqual([['back', ['lat_pulldown']], ['chest', ['chest_fly', 'bench_press']], ['legs', ['leg_press']]])
    expect(notShown).toEqual(['Cable crunch'])
    expect(countVerdicts(all)).toEqual({ improving: 0, flat: 0, dropping: 0, early: 4 })
  })
  it('explains the verdict', () => {
    const reason = (sets: SetRow[]) => verdictReason(buildLift(sets[0].exercise_id, sets)!)
    expect(reason(weeks('lat_pulldown', '2026-01-05', 3, () => 40))).toBe('3 of 6 sessions so far.')
    expect(reason(weeks('lat_pulldown', '2026-01-05', 8, () => 40))).toBe('No change over your last 8 sessions.')
    expect(reason([...weeks('lat_pulldown', '2026-01-05', 8, () => 40), ...weeks('lat_pulldown', '2026-06-01', 2, () => 40)])).toBe('2 of 6 sessions so far since your break.')
    expect(reason(weeks('lat_pulldown', '2026-01-05', 14, () => 40))).toBe('No change over your last 10 sessions.')
    expect(reason(weeks('lat_pulldown', '2026-01-05', 8, (i) => 30 + i))).toMatch(/^Going up [\d.]+ percent every 4 weeks, over your last 8 sessions\.$/)
    expect(reason(weeks('lat_pulldown', '2026-01-05', 8, (i) => 40 - i))).toMatch(/^Going down [\d.]+ percent/)
  })
  it('describes sets', () => {
    const s = (weight_kg: number | null, reps: number) => ({ weight_kg, reps })
    expect(describeSets([s(40, 10), s(40, 9)], 'weight')).toBe('40 kg x 10, 9')
    expect(describeSets([s(16, 10), s(20, 10), s(20, 8)], 'weight')).toBe('16 kg x 10; 20 kg x 10, 8')
    expect(describeSets([s(null, 12), s(null, 11)], 'bodyweight')).toBe('12, 11 reps')
    expect(describeSets([s(null, 60), s(null, 45)], 'time')).toBe('60, 45 seconds')
  })
})

describe('this week', () => {
  const planItems = BASE_PLAN.map((p, i) => ({ ...base, ...p, id: String(i), position: i }) as PlanItem)
  const settings = { training_days: [1, 2, 4, 5], day_overrides: {} as Record<string, number>, comeback_start: null as string | null }
  const week = (sets: SetRow[], o = {}) => weekPerMuscle({ date: '2027-01-07', planItems, focuses: [], settings: { ...settings, ...o }, sets, priority: ['back'] })
  it('compares direct sets from Monday to Sunday with the plan', () => {
    const rows = week([...day('lat_pulldown', '2027-01-03', 40, 10), ...day('lat_pulldown', '2027-01-04', 40, 10), ...day('lat_pulldown', '2027-01-10', 40, 10), ...day('lat_pulldown', '2027-01-11', 40, 10), ...day('leg_press', '2027-01-05', 45, 8, { status: 'skipped' })])
    expect(rows[0]).toEqual({ muscle: 'back', done: 6, planned: 9 })
    expect(rows.find((r) => r.muscle === 'biceps')).toEqual({ muscle: 'biceps', done: 0, planned: 6 })
    expect(rows.find((r) => r.muscle === 'legs')).toEqual({ muscle: 'legs', done: 0, planned: 29 })
    expect(rows.some((r) => r.muscle === 'forearms')).toBe(false)
  })
  it('follows days off and easier weeks', () => {
    expect(week([], { day_overrides: { '2027-01-05': 0, '2027-01-08': 0 } }).some((r) => r.muscle === 'legs')).toBe(false)
    expect(week([], { comeback_start: '2027-01-04' })[0].planned).toBe(6)
  })
  it('finds the Monday', () => expect(['2027-01-04', '2027-01-10', '2026-12-24'].map(mondayOf)).toEqual(['2027-01-04', '2027-01-04', '2026-12-21']))
})

describe('chart scales', () => {
  it('gives a flat line room and never goes below zero', () => {
    const [lo, hi] = yRange([40, 40], 4)
    expect(lo).toBeLessThan(40); expect(hi).toBeGreaterThan(40)
    expect(yRange([0, 1], 10)[0]).toBe(0)
  })
  it('picks round ticks', () => {
    expect(niceTicks([49, 55])).toEqual([50, 52, 54])
    expect(niceTicks([69.8, 71.3])).toEqual([70, 70.5, 71])
  })
  it('places dates by calendar days', () => {
    expect(datePositions(['2026-01-01', '2026-01-03', '2026-01-11'])).toEqual([0, 0.2, 1])
    expect(datePositions(['2026-01-01'])).toEqual([0.5])
    expect([nearest([0, 0.2, 1], 0.05), nearest([0, 0.2, 1], 0.5), nearest([0, 0.2, 1], 2)]).toEqual([0, 1, 2])
  })
  it('names the year only when it matters', () => expect([shortDate('2026-10-05', '2026-12-24'), shortDate('2026-10-05', '2027-01-04')]).toEqual(['5 Oct', '5 Oct 2026']))
})
