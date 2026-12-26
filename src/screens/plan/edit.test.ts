import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { exercise } from '@/data/exercises'
import type { PlanItem } from '@/data/types'
import { closeAccount, db, save, useAccount } from '@/lib/db'
import { added, choices, dayItems, hoursText, moved, setsText, swapped, validNumbers } from './edit'

const item = (id: string, exercise_id: string, position: number, o: Partial<PlanItem> = {}): PlanItem => ({ id, user_id: 'u', updated_at: '', deleted: false, weekday: 3, position, exercise_id, sets: 3, rep_min: 10, rep_max: 12, ...o })
const day = [item('a', 'knee_raise', 20), item('b', 'plank', 21, { rep_min: 30, rep_max: 60 }), item('c', 'hammer_curl', 22)]
const order = (list: { exercise_id: string; position: number }[]) => list.map((p) => [p.exercise_id, p.position])

describe('editing a day', () => {
  it('moves one place and numbers the day again', () => {
    expect(order(moved(day, 'c', -1))).toEqual([['knee_raise', 0], ['hammer_curl', 1], ['plank', 2]])
    expect(moved(day, 'a', -1)).toBe(day)
    expect(moved(day, 'c', 1)).toBe(day)
  })
  it('adds at the end with a sensible range', () => {
    expect(added(day, exercise('cable_crunch'), 3).at(-1)).toMatchObject({ weekday: 3, position: 3, exercise_id: 'cable_crunch', sets: 3, rep_min: 12, rep_max: 15 })
    expect(added([], exercise('plank'), 7)).toEqual([{ weekday: 7, position: 0, exercise_id: 'plank', sets: 3, rep_min: 30, rep_max: 60 }])
  })
  it('keeps the range on a swap unless seconds and reps would mix', () => {
    expect(swapped(day[2], exercise('cable_curl'))).toEqual({ exercise_id: 'cable_curl', rep_min: 10, rep_max: 12 })
    expect(swapped(day[1], exercise('cable_crunch'))).toEqual({ exercise_id: 'cable_crunch', rep_min: 12, rep_max: 15 })
  })
  it('offers only what is possible and not there yet', () => {
    const ids = (all: boolean) => choices('abs', day, (e) => e.id !== 'cable_crunch', all).map((e) => e.id)
    expect(ids(false)).not.toContain('cable_crunch')
    expect(ids(true)).toContain('cable_crunch')
    expect(ids(true)).not.toContain('plank')
  })
  it('refuses numbers the database would refuse', () => {
    expect(validNumbers({ sets: 3, rep_min: 8, rep_max: 8 })).toBe(true)
    for (const bad of [{ sets: 0 }, { sets: 11 }, { rep_min: 13 }, { rep_min: 0 }, { rep_max: 601 }, { rep_min: 9.5 }]) expect(validNumbers({ sets: 3, rep_min: 8, rep_max: 12, ...bad })).toBe(false)
  })
  it('writes sets in plain words', () => {
    expect([setsText(day[0]), setsText(day[1]), setsText({ ...day[0], rep_max: 10 })]).toEqual(['3 x 10 to 12', '3 x 30 to 60 s', '3 x 10'])
    expect([hoursText(48), hoursText(310)]).toEqual(['48 min', '5 h 10 min'])
  })
})

it('saves a new order without making copies', async () => {
  closeAccount(); useAccount('edit')
  await save('plan_items', day)
  await save('plan_items', moved(day, 'c', -1))
  const rows = await db().plan_items.toArray()
  expect(order(dayItems(rows, 3))).toEqual([['knee_raise', 0], ['hammer_curl', 1], ['plank', 2]])
})
