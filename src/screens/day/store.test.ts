import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { SetRow, UserSettings, Workout } from '@/data/types'
import { change, closeAccount, db, save, useAccount } from '@/lib/db'
import { parseSets } from '@/rules/parse'
import { buildMonth } from './month'
import { buildDay, doneValues, type DayData, type Entry } from './model'
import { deleteSet, editSet, finishWorkouts, logDay, logOne, logRemaining, logSets, saveNote, setEffort, skipRemaining, workoutId, type DayRef } from './store'

const TUE = '2027-01-05'
const ref: DayRef = { date: TUE, weekday: 2, focusId: null }
const settings = { training_days: [1, 2, 4, 5], day_overrides: {}, comeback_start: null, start_weights: { incline_press: 30 }, weight_steps: {} } as unknown as UserSettings
const item = { user_id: 'u', updated_at: '', deleted: false, id: 'p', weekday: 2, position: 0, exercise_id: 'incline_press', sets: 3, rep_min: 10, rep_max: 12 }
const live = async () => (await db().sets.toArray()).filter((s) => !s.deleted).sort((a, b) => a.set_no - b.set_no)
const workouts = async () => (await db().workouts.toArray()).filter((w) => !w.deleted)
const data = async (o: Partial<DayData> = {}): Promise<DayData> => ({ date: TUE, planItems: [item], focuses: [], settings, workouts: await db().workouts.toArray(), sets: await db().sets.toArray(), ...o })
const entry = async (o: Partial<DayData> = {}): Promise<Entry> => buildDay(await data(o), TUE).groups[0].entries[0]
const short = (s: SetRow) => [s.set_no, s.weight_kg, s.reps, s.status]
let n = 0
beforeEach(() => { closeAccount(); useAccount(`day${n++}`) })

describe('saving sets', () => {
  it('saves 20 instead of 30 as 3 sets at 20, with 30 kept as the plan', async () => {
    const e = await entry()
    expect(e.target).toMatchObject({ weight_kg: 30, reps: 10 })
    const said = parseSets('did 3 sets of 20 instead of 30, same 10 reps', { sets: 3, weight: 30, reps: 10, kind: 'weight' })
    if (said.type !== 'sets') throw new Error('not read')
    await logSets(ref, e, said.sets)
    expect((await live()).map(short)).toEqual([[1, 20, 10, 'changed'], [2, 20, 10, 'changed'], [3, 20, 10, 'changed']])
    expect((await live()).every((s) => s.planned_weight_kg === 30 && s.planned_reps === 10 && s.rep_range === '10-12' && s.done_at)).toBe(true)
    expect(await workouts()).toMatchObject([{ id: await workoutId(ref), plan_weekday: 2, source: 'app' }])
  })
  it('does not double when Done is tapped twice', async () => {
    const e = await entry()
    const [first, second] = await Promise.all([logRemaining(ref, e, doneValues(e)), logRemaining(ref, e, doneValues(e))])
    expect(first).toBeTypeOf('function')
    expect(second).toBeNull()
    expect(await logRemaining(ref, e, doneValues(e))).toBeNull()
    expect((await live()).map(short)).toEqual([[1, 30, 10, 'done'], [2, 30, 10, 'done'], [3, 30, 10, 'done']])
    expect(await db().sets.count()).toBe(3)
    expect(await db().workouts.count()).toBe(1)
  })
  it('undo restores an empty day, and logging again works', async () => {
    const e = await entry()
    const undo = await logRemaining(ref, e, doneValues(e))
    await undo!()
    expect(await live()).toEqual([]); expect(await workouts()).toEqual([])
    await logOne(ref, e, 1, doneValues(e))
    expect((await live()).map(short)).toEqual([[1, 30, 10, 'done']])
    expect(await workouts()).toHaveLength(1)
  })
  it('logs a whole day as planned, leaves what needs a weight, and undoes it in one go', async () => {
    const extra = { ...item, id: 'q', position: 1, exercise_id: 'bench_press', sets: 2 }
    const day = async () => buildDay(await data({ planItems: [item, extra] }), TUE).groups.flatMap((g) => g.entries)
    await logOne(ref, (await day())[0], 1, { weight: 25, reps: 8 })
    const saved = await logDay(ref, await day())
    expect(saved?.sets).toBe(2)
    // The set that was already there stays as it was, and bench press has no weight yet
    expect((await live()).map(short)).toEqual([[1, 25, 8, 'changed'], [2, 30, 10, 'done'], [3, 30, 10, 'done']])
    expect(await logDay(ref, await day())).toBeNull()
    await saved!.undo()
    expect((await live()).map(short)).toEqual([[1, 25, 8, 'changed']])
  })
  it('plans nothing before the first training day', async () => {
    const later = { ...settings, comeback_start: '2027-01-11' }
    const view = buildDay(await data({ settings: later }), TUE)
    expect(view).toMatchObject({ starts: '2027-01-11', groups: [] })
    const month = buildMonth('2027-01-01', TUE, await data({ settings: later })).days.flatMap((d) => (d ? [[d.date, d.state]] : []))
    expect(Object.fromEntries(month)).toMatchObject({ '2027-01-04': 'none', '2027-01-05': 'rest', '2027-01-12': 'planned' })
  })
  it('undo restores what an edit replaced', async () => {
    const e = await entry()
    await logRemaining(ref, e, doneValues(e))
    const undo = await logSets(ref, await entry(), [{ weight: 25, reps: 8 }, { weight: 25, reps: 8 }])
    expect((await live()).map(short)).toEqual([[1, 25, 8, 'changed'], [2, 25, 8, 'changed'], [3, null, null, 'skipped']])
    await undo()
    expect((await live()).map(short)).toEqual([[1, 30, 10, 'done'], [2, 30, 10, 'done'], [3, 30, 10, 'done']])
  })
  it('leaves a changed set alone when the rest is marked done', async () => {
    const e = await entry()
    await logOne(ref, e, 2, { weight: 20, reps: 10 })
    const now = await entry()
    expect(now.target).toMatchObject({ weight_kg: 30, reps: 10 })
    await logRemaining(ref, now, doneValues(now))
    expect((await live()).map(short)).toEqual([[1, 30, 10, 'done'], [2, 20, 10, 'changed'], [3, 30, 10, 'done']])
  })
  it('skips only what is left', async () => {
    const e = await entry()
    await logOne(ref, e, 1, doneValues(e))
    await skipRemaining(ref, e)
    expect((await live()).map((s) => s.status)).toEqual(['done', 'skipped', 'skipped'])
  })
  it('adds and drops extra sets', async () => {
    const four = Array.from({ length: 4 }, () => ({ weight: 30, reps: 10 }))
    await logSets(ref, await entry(), four)
    expect(await live()).toHaveLength(4)
    await logSets(ref, await entry(), four.slice(1))
    expect((await live()).map((s) => [s.set_no, s.status])).toEqual([[1, 'done'], [2, 'done'], [3, 'done']])
  })
  it('refuses a lift without a weight', async () => {
    const e = await entry({ settings: { ...settings, start_weights: {} } })
    await expect(logRemaining(ref, e, doneValues(e))).rejects.toThrow('weight')
    expect(await db().workouts.count()).toBe(0)
    await logRemaining(ref, e, { weight: 12.5, reps: 10 })
    expect((await live())[0]).toMatchObject({ planned_weight_kg: null, weight_kg: 12.5, status: 'done' })
  })
  it('stores a rest day without a plan weekday', async () => {
    await logRemaining({ ...ref, weekday: 0 }, await entry(), { weight: 30, reps: 10 })
    expect(await workouts()).toMatchObject([{ plan_weekday: null }])
  })
})

describe('later changes', () => {
  it('edits and deletes one set, and brings it back', async () => {
    await logRemaining(ref, await entry(), { weight: 30, reps: 10 })
    await editSet(ref, await entry(), (await live())[1], { weight: 32.5, reps: 9 })
    expect((await live())[1]).toMatchObject({ weight_kg: 32.5, reps: 9, status: 'changed', planned_weight_kg: 30 })
    const undo = await deleteSet(ref, (await live())[1])
    expect((await live()).map((s) => s.set_no)).toEqual([1, 3])
    await undo()
    expect((await live()).map((s) => s.weight_kg)).toEqual([30, 32.5, 30])
  })
  it('gives an imported set a real weight', async () => {
    const [w] = await save('workouts', { local_date: '2026-06-09', plan_weekday: null, focus_id: null, source: 'fitnotes', note: '', finished_at: null })
    await save('sets', { workout_id: w.id, local_date: '2026-06-09', exercise_id: 'incline_press', set_no: 1, planned_weight_kg: null, planned_reps: null, weight_kg: 1, reps: 10, rep_range: null, effort: null, status: 'done', placeholder: true, done_at: null })
    const day = buildDay(await data({ date: '2026-06-09' }), TUE)
    await editSet({ date: '2026-06-09', weekday: 0, focusId: null }, day.groups[0].entries[0], (await live())[0], { weight: 30, reps: 10 })
    expect((await live())[0]).toMatchObject({ weight_kg: 30, placeholder: false, workout_id: w.id, status: 'done' })
    expect(await db().workouts.count()).toBe(1)
  })
  it('adds one exercise to an imported day without bringing in the plan', async () => {
    const date = '2026-06-09'
    const [w] = await save('workouts', { local_date: date, plan_weekday: null, focus_id: null, source: 'fitnotes', note: '', finished_at: null })
    await save('sets', { workout_id: w.id, local_date: date, exercise_id: 'lat_pulldown', set_no: 1, planned_weight_kg: null, planned_reps: null, weight_kg: 40, reps: 10, rep_range: null, effort: null, status: 'done', placeholder: false, done_at: null })
    const before = buildDay(await data({ date }), TUE, ['hammer_curl'])
    const curl = before.groups.flatMap((g) => g.entries).find((e) => e.exercise.id === 'hammer_curl')!
    await logRemaining({ date, weekday: before.plan.weekday, focusId: null }, curl, { weight: 7.5, reps: 10 })
    expect((await workouts()).map((x) => x.plan_weekday)).toEqual([null, null])
    expect(buildDay(await data({ date }), TUE).groups.flatMap((g) => g.entries).map((e) => e.exercise.id).sort()).toEqual(['hammer_curl', 'lat_pulldown'])
    expect(buildMonth('2026-06-01', TUE, await data()).days.find((d) => d?.date === date)?.state).toBe('done')
  })
  it('removes the workout with its last set, unless it has a note', async () => {
    const e = await entry()
    await logOne(ref, e, 1, doneValues(e))
    const undo = await deleteSet(ref, (await live())[0])
    expect(await workouts()).toEqual([])
    await undo()
    const [w] = await workouts()
    await saveNote(w, '  Felt good ')
    await deleteSet(ref, (await live())[0])
    expect(await workouts()).toMatchObject([{ note: 'Felt good' }])
  })
  it('keeps the note and finish time when more is logged', async () => {
    const e = await entry()
    await logOne(ref, e, 1, doneValues(e))
    const undo = await finishWorkouts(await workouts())
    await saveNote((await workouts())[0], 'Busy gym')
    await logRemaining(ref, e, doneValues(e))
    const [w]: Workout[] = await workouts()
    expect(w.note).toBe('Busy gym'); expect(w.finished_at).toBeTruthy()
    await undo()
    expect((await workouts())[0]).toMatchObject({ finished_at: null, note: 'Busy gym' })
  })
  it('stores how much was left on the last set', async () => {
    await logRemaining(ref, await entry(), { weight: 30, reps: 10 })
    await setEffort((await live())[2], 2)
    expect((await live()).map((s) => s.effort)).toEqual([null, null, 2])
  })
  it('keeps the target still when an older session is changed later', async () => {
    const old = await save('sets', { workout_id: 'old', local_date: '2026-12-29', exercise_id: 'incline_press', set_no: 1, planned_weight_kg: null, planned_reps: null, weight_kg: 30, reps: 10, rep_range: '10-12', effort: null, status: 'done', placeholder: false, done_at: null })
    const e = await entry()
    expect(e.target).toMatchObject({ weight_kg: 30, reps: 11 })
    await logOne(ref, e, 1, doneValues(e))
    await change('sets', old[0].id, { weight_kg: 50 })
    expect((await entry()).target).toMatchObject({ weight_kg: 30, reps: 11 })
  })
})
