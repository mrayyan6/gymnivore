import { describe, expect, it } from 'vitest'
import { BASE_PLAN, STARTING_EQUIPMENT } from '@/data/basePlan'
import { exercise, hasExercise, isAvailable } from '@/data/exercises'
import type { Focus, PlanItem, SetRow, Workout } from '@/data/types'
import { addDays } from '@/lib/dates'
import { MAX_MINUTES, minutesFor } from './goal'
import { parseSets, type Planned } from './parse'
import { dayPlan, missedWorkouts, setsPerMuscle } from './plan'
import { groupSessions, nextTarget, workingWeight, type Session } from './target'
import { verdict } from './verdict'

const base = { user_id: 'u', updated_at: '', deleted: false }
let id = 0
type S = Partial<SetRow>
const session = (date: string, weights: number[] | number, reps: number[] | number, o: S & { n?: number } = {}): Session => {
  const n = Array.isArray(weights) ? weights.length : Array.isArray(reps) ? reps.length : (o.n ?? 3)
  return { date, sets: Array.from({ length: n }, (_, i) => ({ ...base, id: String(id++), workout_id: date, local_date: date, exercise_id: 'x', set_no: i + 1, planned_weight_kg: null, planned_reps: null,
    weight_kg: Array.isArray(weights) ? weights[i] : weights, reps: Array.isArray(reps) ? reps[i] : reps, rep_range: null, effort: null, status: 'done', placeholder: false, done_at: null, ...o }) as SetRow) }
}
const lift = { kind: 'weight', step: 2.5 } as const
const next = (sessions: Session[], date: string, o: object = {}) => nextTarget({ exercise: lift, rep_min: 10, rep_max: 12, sessions, date, ...o })

describe('working weight', () => {
  it('uses what was done for two sets, or the middle one', () => {
    expect(workingWeight([{ weight_kg: 16 }, { weight_kg: 16 }, { weight_kg: 20 }])).toBe(16)
    expect(workingWeight([{ weight_kg: 30 }, { weight_kg: 35 }, { weight_kg: 40 }])).toBe(35)
    expect(workingWeight([{ weight_kg: 20 }, { weight_kg: 25 }, { weight_kg: 25 }])).toBe(25)
  })
})

describe('next target', () => {
  it('adds a rep, then weight at the top of the range', () => {
    expect(next([session('2027-01-04', 30, 10)], '2027-01-11')).toMatchObject({ weight_kg: 30, reps: 11, trend: 'up' })
    expect(next([session('2027-01-04', 30, 12)], '2027-01-11')).toMatchObject({ weight_kg: 32.5, reps: 10, trend: 'up' })
  })
  it('goes up early when there was more left, unless the jump is big', () => {
    expect(next([session('2027-01-04', 30, 10, { effort: 2 })], '2027-01-11')).toMatchObject({ weight_kg: 32.5, reps: 10 })
    expect(next([session('2027-01-04', 7.5, 10, { effort: 2 })], '2027-01-11')).toMatchObject({ weight_kg: 7.5, reps: 11 })
  })
  it('repeats after a short session and drops after two', () => {
    const plan = { planned_weight_kg: 30, planned_reps: 11 }
    const one = session('2027-01-04', 30, [11, 11, 9], plan), bad = session('2027-01-11', 30, [10, 9, 8], plan), bad2 = session('2027-01-18', 30, [10, 9, 8], plan)
    expect(next([one], '2027-01-11')).toMatchObject({ weight_kg: 30, reps: 11, trend: 'same' })
    expect(next([one, bad], '2027-01-18')).toMatchObject({ weight_kg: 30, reps: 11, trend: 'same' })
    expect(next([bad, bad2], '2027-01-25')).toMatchObject({ weight_kg: 27.5, reps: 10, trend: 'down' })
  })
  it('handles 20 kg instead of 30 kg', () => {
    const light = session('2027-01-11', 20, 10, { planned_weight_kg: 30, planned_reps: 10, status: 'changed' })
    expect(next([session('2027-01-04', 30, 10), light], '2027-01-18')).toMatchObject({ weight_kg: 27.5, reps: 10, trend: 'down' })
    expect(next([light], '2027-01-18')).toMatchObject({ weight_kg: 20, reps: 11 })
    const again = session('2027-01-18', 20, 10, { planned_weight_kg: 27.5, planned_reps: 10, status: 'changed' })
    expect(next([session('2027-01-04', 30, 10), light, again], '2027-01-25')).toMatchObject({ weight_kg: 20, reps: 11 })
  })
  it('brings a lift back over three weeks after a long break', () => {
    const lat = { exercise: { kind: 'weight', step: 5 } as const, rep_min: 8, rep_max: 12 }
    const old = session('2027-01-11', 40, 10), key = { rep_range: '8-12' }
    const t1 = next([old], '2027-03-02', lat)
    expect(t1).toMatchObject({ weight_kg: 30, reps: 8, trend: 'return' })
    const s1 = session('2027-03-02', 30, 8, { ...key, planned_weight_kg: 30, planned_reps: 8 })
    expect(next([old, s1], '2027-03-04', lat)).toMatchObject({ weight_kg: 30 })
    expect(next([old, s1], '2027-03-09', lat)).toMatchObject({ weight_kg: 35 })
    const s2 = session('2027-03-09', 35, 8, { ...key, planned_weight_kg: 35, planned_reps: 8 })
    expect(next([old, s1, s2], '2027-03-16', lat)).toMatchObject({ weight_kg: 40, reps: 8, reason: 'Back to your old weight of 40 kg.' })
    const s3 = session('2027-03-16', 40, 8, { ...key, planned_weight_kg: 40, planned_reps: 8 })
    expect(next([old, s1, s2, s3], '2027-03-23', lat)).toMatchObject({ weight_kg: 40, reps: 9, trend: 'up' })
  })
  it('stays at the same step of the return when sets were missed', () => {
    const s1 = session('2027-03-02', 30, [8, 6, 5], { planned_weight_kg: 30, planned_reps: 8 })
    expect(next([session('2027-01-11', 40, 10), s1], '2027-03-09', { exercise: { kind: 'weight', step: 5 }, rep_min: 8, rep_max: 12 })).toMatchObject({ weight_kg: 30, trend: 'return' })
  })
  it('keeps two rep ranges of one lift apart', () => {
    const heavy = session('2027-01-07', 45, 6, { rep_range: '6-10' }), light = session('2027-01-05', 40, 9, { rep_range: '8-12' })
    expect(next([light, heavy], '2027-01-12', { rep_min: 8, rep_max: 12 })).toMatchObject({ weight_kg: 40, reps: 10 })
    expect(next([light, heavy], '2027-01-14', { rep_min: 6, rep_max: 10 })).toMatchObject({ weight_kg: 45, reps: 7 })
  })
  it('handles first sessions, bodyweight and timed work', () => {
    expect(next([], '2027-01-04')).toMatchObject({ weight_kg: null, reps: 10, trend: 'start' })
    expect(next([], '2027-01-04', { startWeight: 25 })).toMatchObject({ weight_kg: 25 })
    expect(next([session('2027-01-04', 0, 12)], '2027-01-05', { exercise: { kind: 'bodyweight', step: 1 } })).toMatchObject({ weight_kg: 1, reps: 10 })
    expect(next([session('2027-01-04', 0, 40)], '2027-01-05', { exercise: { kind: 'time', step: 1 }, rep_min: 30, rep_max: 60 })).toMatchObject({ weight_kg: null, reps: 45 })
  })
  it('ignores later sessions, placeholders and skipped sets', () => {
    expect(next([session('2027-01-04', 30, 10), session('2027-01-20', 50, 10)], '2027-01-11')).toMatchObject({ weight_kg: 30 })
    expect(groupSessions([...session('2027-01-04', 1, 10, { placeholder: true }).sets, ...session('2027-01-05', 30, 10, { status: 'skipped' }).sets])).toEqual([])
  })
})

describe('reading a message', () => {
  const plan: Planned = { sets: 3, weight: 30, reps: 10, kind: 'weight' }
  const sets = (n: number, weight: number | null, reps: number) => ({ type: 'sets', sets: Array.from({ length: n }, () => ({ weight, reps })) })
  it.each([
    ['did 3 sets of 20 instead of 30, same 10 reps', 3, 20, 10], ['3 sets of 20 instead of 3 sets of 30', 3, 20, 10], ['20 instead of 30', 3, 20, 10], ['20kg', 3, 20, 10], ['20 kgs', 3, 20, 10],
    ['3x10 at 20', 3, 20, 10], ['3 x 8', 3, 30, 8], ['4x8 @ 32.5kg', 4, 32.5, 8], ['only 2 sets', 2, 30, 10], ['two sets', 2, 30, 10],
    ['8 reps', 3, 30, 8], ['8 instead of 10', 3, 30, 8], ['done', 3, 30, 10], ['same', 3, 30, 10], ['did 3 sets of 10 with 25', 3, 25, 10], ['27.5', 3, 27.5, 10],
  ])('%s', (text, n, w, r) => expect(parseSets(text, plan)).toEqual(sets(n, w, r)))
  it('reads different reps per set', () => {
    expect(parseSets('10, 9, 8', plan)).toMatchObject({ sets: [{ reps: 10 }, { reps: 9 }, { reps: 8 }] })
    expect(parseSets('last set 8', plan)).toMatchObject({ sets: [{ reps: 10 }, { reps: 10 }, { reps: 8 }] })
    expect(parseSets('10, 9, 8 at 25', plan)).toMatchObject({ sets: [{ reps: 10, weight: 25 }, { reps: 9 }, { reps: 8, weight: 25 }] })
  })
  it('asks when a number could be weight or reps', () => {
    expect(parseSets('3 sets of 15', plan)).toEqual({ type: 'choose', value: 15, options: ['weight', 'reps'] })
    expect(parseSets('3 sets of 15', plan, 'weight')).toEqual(sets(3, 15, 10))
    expect(parseSets('12 instead of 10', { ...plan, weight: 10 })).toMatchObject({ type: 'choose', value: 12 })
  })
  it('never guesses at the rest', () => {
    expect(parseSets('skipped', plan)).toEqual({ type: 'skip' })
    expect(parseSets('felt great', plan)).toEqual({ type: 'unknown' })
    expect(parseSets('20 then 25 then 30 for 10 and 8', plan).type).not.toBe('sets')
    expect(parseSets('3x9999', plan)).toEqual({ type: 'unknown' })
  })
  it('treats numbers as seconds for timed work', () => expect(parseSets('45 seconds', { sets: 3, weight: null, reps: 60, kind: 'time' })).toEqual(sets(3, null, 45)))
})

const items = BASE_PLAN.map((p, i) => ({ ...base, ...p, id: String(i), position: i }) as PlanItem)
const settings = { training_days: [1, 2, 4, 5], day_overrides: {}, comeback_start: null as string | null }
const focus: Focus = { ...base, id: 'f', month: '2027-02-01', request_text: '', muscles: ['abs'], summary: '', status: 'active', changes: [{ weekday: 2, exercise_id: 'cable_crunch', sets: 3, rep_min: 10, rep_max: 15 }] }

describe('plan', () => {
  it('has an example week that a normal gym and the time limit allow', () => {
    expect(BASE_PLAN.reduce((n, p) => n + p.sets, 0)).toBe(72)
    expect(setsPerMuscle(BASE_PLAN, true)).toEqual({ chest: 10, back: 9, shoulders: 6, biceps: 6, triceps: 6, forearms: 0, abs: 6, legs: 29 })
    expect(BASE_PLAN.every((p) => hasExercise(p.exercise_id) && p.rep_min <= p.rep_max)).toBe(true)
    expect(BASE_PLAN.filter((p) => !isAvailable(exercise(p.exercise_id), new Set(STARTING_EQUIPMENT)))).toEqual([])
    expect([...new Set(BASE_PLAN.map((p) => p.weekday))]).toEqual([1, 2, 4, 5])
    for (const d of [1, 2, 4, 5]) expect(minutesFor(BASE_PLAN.filter((p) => p.weekday === d))).toBeLessThanOrEqual(MAX_MINUTES)
    expect(BASE_PLAN.filter((p) => exercise(p.exercise_id).muscle === 'legs').every((p) => p.weekday === 2 || p.weekday === 5)).toBe(true)
  })
  it('adds the monthly goal only in its month', () => {
    const on = (date: string) => dayPlan({ date, planItems: items, focuses: [focus], settings }).items
    expect(on('2027-02-02').at(-1)).toMatchObject({ exercise_id: 'cable_crunch', from: 'goal' })
    expect(on('2027-03-02').some((i) => i.from === 'goal')).toBe(false)
    expect(dayPlan({ date: '2027-02-02', planItems: items, focuses: [{ ...focus, status: 'cancelled' }], settings }).items).toHaveLength(6)
  })
  it('shortens an exercise for the month when the goal asks for it', () => {
    const cut = (exercise_id: string) => dayPlan({ date: '2027-02-02', planItems: items, focuses: [{ ...focus, changes: [{ weekday: 2, exercise_id, sets: 2, rep_min: 8, rep_max: 12, cut: true }] }], settings }).items
    expect(cut('leg_curl').find((i) => i.exercise_id === 'leg_curl')).toMatchObject({ sets: 2, from: 'plan' })
    expect(cut('bench_press').map((i) => i.exercise_id)).not.toContain('bench_press')
    expect(items.find((i) => i.weekday === 2 && i.exercise_id === 'leg_curl')!.sets).toBe(3)
  })
  it('makes two easier weeks after a break', () => {
    const s = { ...settings, comeback_start: '2027-03-01' }
    const sum = (date: string) => dayPlan({ date, planItems: items, focuses: [], settings: s }).items.reduce((n, i) => n + i.sets, 0)
    expect([sum('2027-03-02'), sum('2027-03-09'), sum('2027-03-16')]).toEqual([12, 12, 18])
  })
  it('respects days off and moved days', () => {
    expect(dayPlan({ date: '2027-01-03', planItems: items, focuses: [], settings }).weekday).toBe(0)
    expect(dayPlan({ date: '2027-01-05', planItems: items, focuses: [], settings: { ...settings, day_overrides: { '2027-01-05': 5 } } }).weekday).toBe(5)
  })
  it('offers every missed workout, legs too, with the most useful one first', () => {
    const find = (workouts: Workout[], sets: SetRow[], date = '2027-01-07') => missedWorkouts({ date, planItems: items, focuses: [], settings, workouts, sets, startedOn: '2027-01-04', priority: ['chest', 'back', 'biceps'] })
    expect(find([], [])).toEqual([{ date: '2027-01-04', weekday: 1 }, { date: '2027-01-05', weekday: 2 }])
    const did = (date: string, plan_weekday: number) => find([{ ...base, id: date, local_date: date, plan_weekday, focus_id: null, source: 'app', note: '', finished_at: null }], session(date, 30, 10).sets).map((m) => m.weekday)
    expect(did('2027-01-05', 2)).toEqual([1])
    expect(did('2027-01-04', 1)).toEqual([2])
    expect(find([], [], '2027-01-04')).toEqual([])
  })
})

describe('verdict', () => {
  const run = (f: (i: number) => [number, number], n = 8) => Array.from({ length: n }, (_, i) => session(addDays('2027-01-04', i * 7), ...f(i)))
  it('tells up, flat and down apart', () => {
    expect(verdict(run(() => [40, 10]), 'weight').kind).toBe('flat')
    expect(verdict(run((i) => [30 + i, 10]), 'weight').kind).toBe('improving')
    expect(verdict(run((i) => [40 - i, 10]), 'weight').kind).toBe('dropping')
    expect(verdict(run((i) => [30, 10 + (i % 2)]), 'weight').kind).toBe('flat')
    expect(verdict(run((i) => (i === 7 ? [10, 5] : [30 + i, 10])), 'weight').kind).toBe('improving')
  })
  it('waits for enough sessions and restarts after a break', () => {
    expect(verdict(run(() => [30, 10], 5), 'weight')).toEqual({ kind: 'early', sessions: 5, needed: 6 })
    expect(verdict([...run((i) => [30 + i, 10]), session('2027-06-01', 20, 10)], 'weight')).toMatchObject({ kind: 'early', sessions: 1 })
  })
})

describe('confirmed start weight', () => {
  const old = session('2027-01-11', 40, 10), dips = { exercise: { kind: 'weight', step: 5 } as const, startWeight: 35 }
  it('replaces imported history, also on the way back', () => {
    expect(next([session('2027-03-08', 40, 10)], '2027-03-12', dips)).toMatchObject({ weight_kg: 35, reps: 10 })
    expect(next([old], '2027-03-02', dips)).toMatchObject({ weight_kg: 30, trend: 'return' })
    expect(next([old], '2027-03-02', { ...dips, startWeight: 40 })).toMatchObject({ weight_kg: 30 })
  })
  it('stops counting once the app has its own session', () => {
    expect(next([old, session('2027-03-08', 45, 10, { planned_weight_kg: 45, planned_reps: 10, rep_range: '10-12' }), session('2027-03-15', 45, 10, { planned_weight_kg: 45, planned_reps: 10, rep_range: '10-12' })], '2027-03-19', dips).weight_kg).toBe(45)
  })
})

describe('coming back with start weights only', () => {
  const lat = { exercise: { kind: 'weight', step: 5 } as const, rep_min: 8, rep_max: 12, startWeight: 40, comebackStart: '2027-03-01' }
  const done = (date: string, w: number) => session(date, w, 8, { rep_range: '8-12', planned_weight_kg: w, planned_reps: 8 })
  it('goes 80, 90, then 100 percent, then moves on', () => {
    expect(next([], '2027-03-02', lat)).toMatchObject({ weight_kg: 30, reps: 8, trend: 'return' })
    expect(next([], '2027-02-26', lat)).toMatchObject({ weight_kg: 30 })
    expect(next([done('2027-03-02', 30)], '2027-03-04', lat)).toMatchObject({ weight_kg: 30 })
    expect(next([done('2027-03-02', 30)], '2027-03-09', lat)).toMatchObject({ weight_kg: 35 })
    expect(next([done('2027-03-02', 30), done('2027-03-09', 35)], '2027-03-16', lat)).toMatchObject({ weight_kg: 40 })
    expect(next([done('2027-03-02', 30), done('2027-03-09', 35), done('2027-03-16', 40)], '2027-03-23', lat)).toMatchObject({ weight_kg: 40, reps: 9 })
  })
  it('changes nothing without a start weight, without the easier weeks, or with real history', () => {
    expect(next([], '2027-03-02', { ...lat, startWeight: null })).toMatchObject({ weight_kg: null, trend: 'start' })
    expect(next([], '2027-03-02', { ...lat, comebackStart: null })).toMatchObject({ weight_kg: 40, trend: 'start' })
    expect(next([session('2027-01-11', 45, 10)], '2027-03-02', { ...lat, startWeight: 45 })).toMatchObject({ weight_kg: 35 })
  })
})
