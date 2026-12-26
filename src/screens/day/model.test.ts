import { describe, expect, it } from 'vitest'
import { BASE_PLAN } from '@/data/basePlan'
import { exercise } from '@/data/exercises'
import type { PlanItem, SetRow, UserSettings, Workout } from '@/data/types'
import { buildDay, buildSlots, chooseDay, doneValues, isDate, startedOn, tally, type DayData } from './model'
import { buildMonth, monthGrid, nextMonth, previousMonth } from './month'
import { amount, amountNote, setsText } from './text'

const base = { user_id: 'u', updated_at: '', deleted: false }
const planItems = BASE_PLAN.map((p, i) => ({ ...base, ...p, id: String(i), position: i }) as PlanItem)
const settings = { ...base, id: 'u', training_days: [1, 2, 4, 5], day_overrides: {}, comeback_start: null, start_weights: {}, weight_steps: {} } as unknown as UserSettings
let n = 0
const workout = (date: string, weekday: number | null, o: Partial<Workout> = {}): Workout => ({ ...base, id: `w${date}${weekday}`, local_date: date, plan_weekday: weekday, focus_id: null, source: 'app', note: '', finished_at: null, ...o })
const rows = (w: Workout, exercise_id: string, count: number, o: Partial<SetRow> = {}): SetRow[] => Array.from({ length: count }, (_, i) => ({
  ...base, id: `s${n++}`, workout_id: w.id, local_date: w.local_date, exercise_id, set_no: i + 1, planned_weight_kg: null, planned_reps: null, weight_kg: 40, reps: 10,
  rep_range: null, effort: null, status: 'done', placeholder: false, done_at: null, ...o }))
/** 2027-01-04 is a Monday */
const MON = '2027-01-04'
const data = (o: Partial<DayData> = {}): DayData => ({ date: MON, planItems, focuses: [], settings, workouts: [], sets: [], ...o })
const entryOf = (d: DayData, id: string, today = d.date) => buildDay(d, today).groups.flatMap((g) => g.entries).find((e) => e.exercise.id === id)!

describe('dates in the address', () => {
  it.each([['2027-01-05', true], ['2026-02-31', false], ['2027-1-5', false], ['today', false], ['1999-01-01', false], [undefined, false]])('%s', (s, ok) => expect(isDate(s)).toBe(ok))
})

describe('day page', () => {
  it('groups by muscle, in plan order', () => {
    const view = buildDay(data(), MON)
    expect(view.groups.map((g) => [g.muscle, g.entries.map((e) => e.exercise.id)])).toEqual([
      ['chest', ['bench_press']], ['back', ['lat_pulldown', 'cable_row']], ['shoulders', ['shoulder_press']], ['biceps', ['incline_db_curl']], ['triceps', ['pushdown']],
    ])
    expect(tally(view.groups.flatMap((g) => g.entries))).toMatchObject({ planned: 19, done: 0, left: 19 })
  })
  it('uses only sets from before the date for the target', () => {
    const before = workout('2026-12-28', 1), after = workout('2027-01-07', 4)
    const d = data({ workouts: [before, after], sets: [...rows(before, 'lat_pulldown', 3, { rep_range: '8-12' }), ...rows(after, 'lat_pulldown', 3, { weight_kg: 60 })] })
    expect(entryOf(d, 'lat_pulldown', '2027-01-08').target).toMatchObject({ weight_kg: 40, reps: 11 })
  })
  it('keeps the target still once logging started', () => {
    const w = workout(MON, 1)
    const d = data({ workouts: [w], sets: rows(w, 'lat_pulldown', 1, { planned_weight_kg: 40, planned_reps: 11, rep_range: '8-12', weight_kg: 20, status: 'changed' }), settings: { ...settings, start_weights: { lat_pulldown: 50 } } })
    expect(entryOf(d, 'lat_pulldown')).toMatchObject({ target: { weight_kg: 40, reps: 11 }, planned: 3 })
    expect(entryOf(d, 'lat_pulldown').slots.map((s) => !!s.row)).toEqual([true, false, false])
  })
  it('shows last time for the same rep range', () => {
    const mon = workout('2026-12-28', 1), thu = workout('2026-12-31', 4)
    const d = data({ workouts: [mon, thu], sets: [...rows(mon, 'lat_pulldown', 3, { rep_range: '8-12' }), ...rows(thu, 'lat_pulldown', 3, { rep_range: '6-10', weight_kg: 45 })] })
    expect(entryOf(d, 'lat_pulldown').last?.date).toBe('2026-12-28')
  })
  it('shows an old FitNotes day exactly as logged, without the plan', () => {
    const w = workout('2026-06-09', null, { source: 'fitnotes' })
    const view = buildDay(data({ date: '2026-06-09', workouts: [w], sets: rows(w, 'lat_pulldown', 2) }), MON)
    expect(view.imported).toBe(true)
    expect(view.groups.flatMap((g) => g.entries).map((e) => [e.exercise.id, e.planned, e.slots.length, e.target])).toEqual([['lat_pulldown', 0, 2, null]])
  })
  it('shows no plan on days before the app was used', () => {
    expect(buildDay(data({ date: '2026-08-04' }), MON).groups).toEqual([])
    expect(buildDay(data({ date: '2026-08-04', settings: { ...settings, day_overrides: { '2026-08-04': 1 } } }), MON).groups).toHaveLength(5)
  })
  it('keeps logged sets in view after changing the day', () => {
    const real = { planned_weight_kg: 40, planned_reps: 10 }
    const w = workout(MON, 1)
    const view = buildDay(data({ workouts: [w], sets: [...rows(w, 'lat_pulldown', 3, real), ...rows(w, 'cable_row', 1, real), ...rows(w, 'hammer_curl', 1, real)], settings: { ...settings, day_overrides: { [MON]: 4 } } }), MON)
    const all = view.groups.flatMap((g) => g.entries)
    expect(all.find((e) => e.exercise.id === 'lat_pulldown')).toMatchObject({ from: 'extra', planned: 3 })
    expect(all.find((e) => e.exercise.id === 'cable_row')?.slots.map((s) => !!s.row)).toEqual([true, false, false])
    expect(all.find((e) => e.exercise.id === 'hammer_curl')).toMatchObject({ from: 'plan', planned: 3 })
    expect(all.find((e) => e.exercise.id === 'hammer_curl')?.slots.map((s) => !!s.row)).toEqual([true, false, false])
  })
  it('switches to another day and back, also after a set was logged', () => {
    const away = { ...settings, day_overrides: chooseDay(settings, MON, 4) }
    const w = workout(MON, 4), logged = { workouts: [w], sets: rows(w, 'hammer_curl', 1, { planned_reps: 10 }) }
    expect(buildDay(data({ ...logged, settings: away }), MON).plan.weekday).toBe(4)
    for (const back of [1, null]) expect(buildDay(data({ ...logged, settings: { ...away, day_overrides: chooseDay(away, MON, back) } }), MON).plan.weekday).toBe(1)
    expect(buildDay(data({ date: '2026-08-04', settings: { ...settings, day_overrides: chooseDay(settings, '2026-08-04', 1) } }), MON).groups).toHaveLength(5)
  })
  it('keeps the logged plan when training days change later', () => {
    const w = workout(MON, 1)
    const view = buildDay(data({ workouts: [w], sets: rows(w, 'lat_pulldown', 1), settings: { ...settings, training_days: [2] } }), MON)
    expect(view.plan.weekday).toBe(1)
  })
  it('fills free set numbers', () => {
    const w = workout(MON, 1)
    expect(buildSlots(rows(w, 'plank', 1, { set_no: 2 }), 3).map((s) => [s.no, !!s.row])).toEqual([[1, false], [2, true], [3, false]])
  })
  it('asks for a weight on a first time lift, then reuses it', () => {
    const w = workout(MON, 1)
    expect(doneValues(entryOf(data(), 'cable_row'))).toEqual({ weight: null, reps: 8 })
    expect(doneValues(entryOf(data({ workouts: [w], sets: rows(w, 'cable_row', 1, { planned_reps: 8, weight_kg: 25 }) }), 'cable_row'))).toEqual({ weight: 25, reps: 8 })
  })
})

describe('calendar', () => {
  const month = (d: Partial<DayData>, today: string, m = '2027-01-01') => {
    const view = buildMonth(m, today, data(d))
    return { ...view, state: (date: string) => view.days.find((x) => x?.date === date)?.state }
  }
  it('builds Monday first grids, also with 6 weeks', () => {
    expect(monthGrid('2026-08-01')).toHaveLength(42)
    expect(monthGrid('2027-02-01')).toHaveLength(28)
    expect(monthGrid('2026-08-01').indexOf('2026-08-01')).toBe(5)
    expect([nextMonth('2027-01-01'), nextMonth('2027-02-01'), nextMonth('2026-12-01'), previousMonth('2027-01-01')]).toEqual(['2027-02-01', '2027-03-01', '2027-01-01', '2026-12-01'])
  })
  it('never calls days before the start missed', () => {
    expect(month({}, '2027-01-20').state(MON)).toBe('none')
    const m = month({ settings: { ...settings, comeback_start: '2027-01-11' } }, '2027-01-21')
    expect([m.state('2027-01-08'), m.state('2027-01-11'), m.state('2027-01-17'), m.state('2027-01-21'), m.state('2027-01-24')]).toEqual(['none', 'missed', 'rest', 'planned', 'rest'])
  })
  it('counts an old day that was filled in later from the day it was typed', () => {
    const w = workout('2026-10-06', 2)
    expect(startedOn([w], rows(w, 'plank', 1, { done_at: '2027-01-05T10:00:00Z' }), null)).toBe('2027-01-05')
  })
  it('tells done, partly done and only skipped apart', () => {
    const w = workout(MON, 1)
    const plan = BASE_PLAN.filter((p) => p.weekday === 1)
    const all = plan.flatMap((p) => rows(w, p.exercise_id, p.sets))
    expect(month({ workouts: [w], sets: all }, '2027-01-20').state(MON)).toBe('done')
    expect(month({ workouts: [w], sets: all.slice(1) }, '2027-01-20').state(MON)).toBe('partly')
    expect(month({ workouts: [{ ...w, finished_at: 'x' }], sets: all.slice(1) }, '2027-01-20').state(MON)).toBe('done')
    expect(month({ workouts: [{ ...w, finished_at: 'x' }], sets: all.slice(0, 5) }, '2027-01-20').state(MON)).toBe('partly')
    expect(month({ settings: { ...settings, comeback_start: '2027-01-04' }, workouts: [w], sets: all.map((s) => ({ ...s, status: 'skipped' })) }, '2027-01-20').state(MON)).toBe('missed')
  })
  it('counts imported days as done and sums the month', () => {
    const w = workout('2026-06-09', null, { source: 'fitnotes' }), other = workout('2026-05-31', null, { source: 'fitnotes' })
    const m = month({ workouts: [w, other], sets: [...rows(w, 'lat_pulldown', 3), ...rows(w, 'plank', 4), ...rows(other, 'plank', 9)] }, MON, '2026-06-01')
    expect(m).toMatchObject({ workouts: 1, sets: 7, perMuscle: { back: 1, abs: 1, biceps: 0 } })
    expect(m.days.find((d) => d?.date === '2026-06-09')).toMatchObject({ state: 'done', muscles: ['abs', 'back'] })
  })
})

describe('wording', () => {
  it('reads naturally', () => {
    const lift = exercise('hammer_curl'), hold = exercise('plank'), bug = exercise('dead_bug'), raise = exercise('knee_raise')
    expect([amount(lift, 7.5, 10), amount(hold, null, 45), amount(bug, null, 1), amount(raise, 4, 12)]).toEqual(['7.5 kg x 10', '45 seconds', '1 rep', '4 kg x 12'])
    expect([amountNote(lift, 7.5), amountNote(bug, null), amountNote(raise, 4), amountNote(raise, null)]).toEqual(['per hand', 'each side', 'added weight', ''])
    expect(setsText(lift, [{ weight_kg: 40, reps: 10 }, { weight_kg: 40, reps: 9 }])).toBe('40 kg x 10, 9')
    expect(setsText(lift, [{ weight_kg: 40, reps: 10 }, { weight_kg: 35, reps: 9 }])).toBe('40 kg x 10, 35 kg x 9')
  })
})
