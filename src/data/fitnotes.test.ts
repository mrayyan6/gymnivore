import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { closeAccount, db, remove, save, useAccount } from '@/lib/db'
import { mondaysFrom, parseFitNotes, preview, readCsv, suggestEasyWeeks, toSeconds } from './fitnotes'

// Every workout in this file is made up.
const HEAD = 'Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment'
const line = (date: string, exercise: string, { weight = '', unit = 'kgs', reps = '', time = '' } = {}) => `${date},${exercise},Any,${weight},${unit},${reps},,,${time},`
const file = (...lines: string[]) => [HEAD, ...lines].join('\n')
const TWO_DAYS = file(
  line('2026-03-02', 'Lat Pulldown', { weight: '40.0', reps: '10' }), line('2026-03-02', 'Lat Pulldown', { weight: '40.0', reps: '9' }), line('2026-03-02', 'Plank', { weight: '1.0', reps: '1', time: '0:01:00' }),
  line('2026-03-09', 'Lat Pulldown', { weight: '50.0', reps: '8' }), line('2026-03-09', 'Lat Pulldown', { weight: '50.0', reps: '8' }),
)

let n = 0
beforeEach(() => { closeAccount(); useAccount(`fitnotes${n++}`) })

describe('reading the file', () => {
  it('reads quotes, commas and line breaks inside a cell, and knows the line of each row', () => {
    expect(readCsv('\uFEFFa,"b, ""c"""\r\n\r\n"two\nlines",d\r\ne,f')).toEqual([{ line: 1, cells: ['a', 'b, "c"'] }, { line: 3, cells: ['two\nlines', 'd'] }, { line: 5, cells: ['e', 'f'] }])
  })
  it('reads times', () => expect(['0:01:30', '1:30', '90', ''].map(toSeconds)).toEqual([90, 90, null, null]))
  it('numbers the sets of each exercise and day', () => {
    const { sets, unknown, problems } = parseFitNotes(TWO_DAYS)
    expect(sets.map((s) => [s.date, s.exercise_id, s.set_no, s.weight_kg, s.reps])).toEqual([
      ['2026-03-02', 'lat_pulldown', 1, 40, 10], ['2026-03-02', 'lat_pulldown', 2, 40, 9], ['2026-03-02', 'plank', 1, null, 60], ['2026-03-09', 'lat_pulldown', 1, 50, 8], ['2026-03-09', 'lat_pulldown', 2, 50, 8],
    ])
    expect([unknown, problems]).toEqual([[], []])
  })
  it('turns pounds into kilograms, and keeps a stand in weight out of the progress', () => {
    const { sets } = parseFitNotes(file(line('2026-03-02', 'Leg Press', { weight: '100', unit: 'lbs', reps: '10' }), line('2026-03-02', 'Cable Crunch', { weight: '1.0', reps: '12' })))
    expect(sets).toMatchObject([{ weight_kg: 45.36, placeholder: false }, { weight_kg: 1, placeholder: true }])
  })
  it('lists what it cannot use instead of dropping it', () => {
    const { sets, unknown, problems } = parseFitNotes(file(
      line('2026-03-02', 'Moon Walk', { weight: '10', reps: '10' }), line('2026-03-09', 'Moon Walk', { weight: '10', reps: '10' }), line('2026-02-30', 'Leg Press', { weight: '100', reps: '10' }),
      line('2026-03-02', 'Leg Press', { weight: '100' }), line('2026-03-02', 'Leg Press', { weight: '100', unit: 'stone', reps: '10' }), line('2026-03-02', 'Plank'), line('2026-03-02', ''),
    ))
    expect(sets).toEqual([])
    expect(unknown).toEqual([{ name: 'Moon Walk', sets: 2 }])
    expect(problems).toEqual([
      { line: 4, text: 'Leg Press: "2026-02-30" is not a date the app can use' }, { line: 5, text: 'Leg Press: no reps' }, { line: 6, text: 'Leg Press: unknown weight unit "stone"' },
      { line: 7, text: 'Plank: no time' }, { line: 8, text: 'no exercise name' },
    ])
  })
  it('refuses another kind of file', () => {
    expect(() => parseFitNotes('Name,Age\nA,1')).toThrow('Missing columns: date, exercise, weight, weight unit, reps, time.')
    expect(() => parseFitNotes('')).toThrow('does not look like a FitNotes export')
  })
})

describe('importing', () => {
  it('says what would happen, and saves only when asked', async () => {
    const p = await preview(TWO_DAYS)
    expect(p).toMatchObject({ total: 5, days: 2, exercises: 2, from: '2026-03-02', to: '2026-03-09', newSets: 5, newDays: 2, alreadyHere: 0, keptDays: [], placeholders: 1 })
    expect(p.startWeights).toEqual([{ exercise_id: 'lat_pulldown', weight_kg: 50, date: '2026-03-09' }])
    expect(await db().sets.count()).toBe(0)
    expect(await p.run()).toEqual({ sets: 5, days: 2 })
    expect(await db().sets.count()).toBe(5)
    expect(await db().workouts.toArray()).toMatchObject([{ source: 'fitnotes', plan_weekday: null }, { source: 'fitnotes', plan_weekday: null }])
  })
  it('adds nothing twice, and only the new day of a longer file', async () => {
    const first = await preview(TWO_DAYS)
    await first.run()
    expect(await first.run()).toEqual({ sets: 0, days: 0 })
    const longer = await preview(`${TWO_DAYS}\n${line('2026-03-16', 'Leg Press', { weight: '100', reps: '10' })}`)
    expect(longer).toMatchObject({ total: 6, newSets: 1, newDays: 1, alreadyHere: 5 })
    expect(await longer.run()).toEqual({ sets: 1, days: 1 })
    expect([await db().sets.count(), await db().workouts.count()]).toEqual([6, 3])
  })
  it('leaves days alone that were logged in the app', async () => {
    await save('workouts', { local_date: '2026-03-02', plan_weekday: 1, focus_id: null, source: 'app', note: '', finished_at: null })
    const p = await preview(TWO_DAYS)
    expect(p).toMatchObject({ newSets: 2, newDays: 1, keptDays: ['2026-03-02'] })
    await p.run()
    expect((await db().sets.toArray()).every((s) => s.local_date === '2026-03-09')).toBe(true)
  })
  it('does not bring back what the user deleted', async () => {
    await (await preview(TWO_DAYS)).run()
    const [set] = await db().sets.where('local_date').equals('2026-03-02').toArray(), [day] = await db().workouts.where('local_date').equals('2026-03-09').toArray()
    await remove('sets', set.id); await remove('workouts', day.id)
    expect((await preview(TWO_DAYS)).newSets).toBe(0)
  })
})

describe('after a break', () => {
  it('offers Mondays, starting with today when it is one', () => {
    expect(mondaysFrom('2026-03-02', 2)).toEqual(['2026-03-02', '2026-03-09'])
    expect(mondaysFrom('2026-03-03', 2)).toEqual(['2026-03-09', '2026-03-16'])
  })
  it('suggests easier weeks after more than 28 days', () => {
    expect([suggestEasyWeeks('2026-03-02', '2026-03-30'), suggestEasyWeeks('2026-03-02', '2026-03-31'), suggestEasyWeeks(null, '2026-03-31')]).toEqual([false, true, false])
  })
})
