import { describe, expect, it } from 'vitest'
import { BASE_PLAN, STARTING_EQUIPMENT } from '@/data/basePlan'
import type { Equipment } from '@/data/types'
import { exercisesOn, lostWithout, suggestTypes, TYPES, typeLabel } from './gym'

const machine = (type: string, id = type, exercise_ids: string[] = []): Equipment => ({ id, user_id: 'u', updated_at: '', deleted: false, type, name: type, note: '', photo_path: null, exercise_ids, confirmed: true })
const gym = STARTING_EQUIPMENT.map((t) => machine(t))
const planned = BASE_PLAN.map((p) => p.exercise_id)
const lost = (id: string, list = gym) => lostWithout(id, list, planned).map((e) => e.id)

describe('removing equipment', () => {
  it('names the planned exercises that need it', () => {
    expect(lost('leg_press')).toEqual(['leg_press'])
    expect(lost('dumbbells').sort()).toEqual(['hammer_curl', 'incline_db_curl', 'incline_db_press', 'lateral_raise'])
  })
  it('stays quiet when something else covers it or the plan does not use it', () => {
    expect(lost('lat_pulldown')).toEqual([])
    expect(lost('ez_bar')).toEqual([])
    expect(lost('leg_press', [...gym, machine('leg_press', 'second')])).toEqual([])
    expect(lost('leg_press', [...gym, machine('other', 'x', ['leg_press'])])).toEqual([])
  })
})

it('lists exercises from the type and the ones ticked by hand', () => {
  expect(exercisesOn(machine('leg_press')).map((e) => e.id)).toEqual(['leg_press'])
  expect(exercisesOn(machine('other', 'x', ['plank', 'gone'])).map((e) => e.id)).toEqual(['plank'])
})

describe('typed names', () => {
  it.each([
    ['pec deck', 'chest_fly_machine'], ['Hamstring curl', 'leg_curl'], ['cable crossover', 'cable_station'], ['functional trainer', 'cable_station'], ['smith', 'smith_machine'],
    ['guided bar', 'smith_machine'], ['lat pull down', 'lat_pulldown'], ['spider curl', 'preacher_machine'], ['chest supported row', 'chest_supported_row'],
    ['calf raises', 'calf_machine'], ['dumbbell', 'dumbbells'], ['overhead shoulder press machine', 'shoulder_press_machine'], ['incline bench', 'incline_bench'],
  ])('%s', (text, type) => expect(suggestTypes(text)[0]).toBe(type))
  it('finds every type by its own name', () => { for (const t of TYPES) expect(suggestTypes(typeLabel(t) ?? '')[0]).toBe(t) })
  it('suggests nothing for unknown words', () => {
    expect(suggestTypes('treadmill')).toEqual([])
    expect(suggestTypes('machine')).toEqual([])
    expect(suggestTypes('  ')).toEqual([])
  })
})
