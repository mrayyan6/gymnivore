import { describe, expect, it } from 'vitest'
import { BASE_PLAN, STARTING_EQUIPMENT } from '@/data/basePlan'
import type { Equipment, PlanItem } from '@/data/types'
import { applyChanges, changedRows, checkChanges, outcome, type ChangeInput, type PlanChange } from './changes'
import { minutesFor } from './goal'

const row = { user_id: 'u', updated_at: '', deleted: false }
const plan = BASE_PLAN.map((p, i): PlanItem => ({ ...row, ...p, id: String(i), position: i }))
const equipment = STARTING_EQUIPMENT.map((type): Equipment => ({ ...row, id: type, type, name: type, note: '', photo_path: null, exercise_ids: [], confirmed: true }))
const settings: ChangeInput['settings'] = { training_days: [1, 2, 4, 5], priority_muscles: ['chest', 'back', 'biceps'] }
const input = (o: Partial<ChangeInput> = {}): ChangeInput => ({ planItems: plan, equipment, settings, ...o })
const make = (op: PlanChange['op'], weekday: number, exercise_id: string, o: Partial<PlanChange> = {}): PlanChange => ({ op, weekday, exercise_id, new_exercise_id: null, sets: null, rep_min: null, rep_max: null, why: '', ...o })
const swap = (weekday: number, from: string, to: string, o: Partial<PlanChange> = {}) => make('swap', weekday, from, { new_exercise_id: to, ...o })
const resize = (weekday: number, sets: number) => plan.map((p) => (p.weekday === weekday ? { ...p, sets } : p))
const day = (list: ReturnType<typeof applyChanges>, d: number) => list.filter((p) => p.weekday === d && !('deleted' in p && p.deleted)).sort((a, b) => a.position - b.position)

describe('applying changes', () => {
  it('adds at the end, removes, swaps in place and edits, and leaves the rest alone', () => {
    const changes = [make('add', 4, 'face_pull'), make('remove', 4, 'chest_fly'), swap(4, 'hammer_curl', 'cable_curl', { sets: 4 }), make('edit', 4, 'lateral_raise', { rep_max: 20 })]
    expect(day(applyChanges(plan, changes), 4).map((p) => [p.exercise_id, p.sets, p.rep_min, p.rep_max])).toEqual([
      ['incline_db_press', 3, 8, 12], ['chest_supported_row', 3, 8, 12], ['lateral_raise', 3, 12, 20], ['cable_curl', 4, 10, 12], ['overhead_extension', 3, 10, 12], ['face_pull', 3, 10, 12],
    ])
    expect(changedRows(plan, changes)).toHaveLength(4)
    expect(applyChanges(plan, changes).filter((p) => plan.includes(p as PlanItem))).toHaveLength(plan.length - 3)
  })
  it('gives the same plan in any order', () => {
    const changes = [make('add', 1, 'cable_crunch'), make('remove', 1, 'shoulder_press'), swap(1, 'pushdown', 'vbar_pushdown')]
    expect(day(applyChanges(plan, changes), 1)).toEqual(day(applyChanges(plan, changes.toReversed()), 1))
  })
  it('uses a fresh range when reps become seconds', () => {
    expect(outcome(swap(5, 'knee_raise', 'plank'), plan).after).toMatchObject({ sets: 3, rep_min: 30, rep_max: 60 })
  })
  it('keeps positions inside the database limit', () => {
    const high = plan.map((p) => (p.weekday === 4 ? { ...p, position: p.position + 83 } : p))
    expect(Math.max(...high.map((p) => p.position))).toBe(100)
    const list = day(applyChanges(high, [make('add', 4, 'face_pull'), make('add', 4, 'cable_crunch')]), 4)
    expect(list.every((p) => p.position <= 100)).toBe(true)
    expect(list.map((p) => p.exercise_id).slice(-2)).toEqual(['face_pull', 'cable_crunch'])
  })
})

describe('checking one change', () => {
  it.each<[string, PlanChange, string]>([
    ['an exercise that is not there', make('remove', 1, 'plank'), 'not in your plan on Monday'],
    ['an unknown exercise', make('add', 2, 'moon_walk'), 'not in the app'],
    ['missing equipment', make('add', 1, 'hack_squat'), 'nothing for Hack squat'],
    ['a day off', make('add', 7, 'cable_crunch'), 'Sunday is a day off'],
    ['too many sets', make('edit', 4, 'hammer_curl', { sets: 7 }), '1 to 6 sets'],
    ['too few reps', make('edit', 4, 'hammer_curl', { rep_min: 3 }), '4 to 30 reps'],
    ['too many reps', make('edit', 4, 'hammer_curl', { rep_max: 31 }), '4 to 30 reps'],
    ['a range the wrong way round', make('edit', 4, 'hammer_curl', { rep_min: 14 }), 'lowest number first'],
    ['too short a hold', make('edit', 2, 'plank', { rep_min: 10 }), '20 to 120 seconds'],
    ['a swap to nothing', make('swap', 4, 'hammer_curl'), 'No other exercise'],
    ['an edit that changes nothing', make('edit', 4, 'hammer_curl', { sets: 3 }), 'says already'],
    ['a second copy on one day', make('add', 4, 'hammer_curl'), 'already on Thursday'],
    ['a swap to something already there', swap(4, 'lateral_raise', 'hammer_curl'), 'already on Thursday'],
  ])('rejects %s', (_, change, reason) => expect(checkChanges([change], input())[0]).toContain(reason))
  it.each<[string, PlanChange]>([
    ['the sample swap', swap(1, 'incline_db_curl', 'lateral_raise', { sets: 3, rep_min: 12, rep_max: 15 })],
    ['removing a leg exercise', make('remove', 2, 'leg_extension')],
    ['a leg exercise on a day for the upper body', make('add', 1, 'smith_squat')],
    ['a swap to a leg exercise on such a day', swap(4, 'hammer_curl', 'leg_press')],
    ['an extra on Thursday', make('add', 4, 'cable_crunch')],
    ['more sets on Thursday', make('edit', 4, 'hammer_curl', { sets: 4 })],
  ])('allows %s', (_, change) => expect(checkChanges([change], input())).toEqual([null]))
  it('allows removing something on a day off', () => {
    expect(checkChanges([make('remove', 5, 'knee_raise')], input({ settings: { ...settings, training_days: [1, 2] } }))).toEqual([null])
  })
  it('lets go of an exercise the gym does not have', () => {
    const none = input({ equipment: [] })
    expect(checkChanges([make('remove', 1, 'pushdown')], none)).toEqual([null])
    expect(checkChanges([swap(1, 'pushdown', 'vbar_pushdown')], none)[0]).toContain('nothing for')
  })
  it('leaves an old high number of sets alone when only the reps change', () => {
    expect(checkChanges([make('edit', 4, 'hammer_curl', { rep_max: 15 })], input({ planItems: resize(4, 8) }))).toEqual([null])
  })
})

describe('checking the finished week', () => {
  const long = plan.map((p) => (p.weekday === 1 ? { ...p, sets: p.sets + 1 } : p))
  it('does not care about the order of a paired add and remove', () => {
    expect(minutesFor(long.filter((p) => p.weekday === 1))).toBeGreaterThan(70)
    const pair = [make('add', 1, 'cable_crunch'), make('remove', 1, 'pushdown')]
    expect(checkChanges(pair, input({ planItems: long }))).toEqual([null, null])
    expect(checkChanges(pair, input({ planItems: long }), new Set([1]))[0]).toMatch(/Monday would take about \d+ minutes/)
    expect(checkChanges(pair, input({ planItems: long }), new Set())).toEqual([null, null])
  })
  it('lets a day that is already too long shrink but not grow', () => {
    const over = input({ planItems: resize(1, 6) })
    expect(minutesFor(over.planItems.filter((p) => p.weekday === 1))).toBeGreaterThan(75)
    expect(checkChanges([make('edit', 1, 'pushdown', { sets: 4 })], over)).toEqual([null])
    expect(checkChanges([make('add', 1, 'cable_crunch')], over)[0]).toContain('The limit is 75')
  })
  it('keeps the week within 6 sets, counting the result and not each step', () => {
    const cuts = [make('remove', 1, 'pushdown'), make('remove', 4, 'overhead_extension'), make('remove', 5, 'calf_raise')]
    expect(checkChanges(cuts, input())).toEqual([null, null, expect.stringContaining('from 72 to 63 sets')])
    const back = [make('add', 2, 'cable_crunch'), make('add', 4, 'face_pull')]
    expect(checkChanges([...cuts, ...back], input())).toEqual([null, null, null, null, null])
  })
  it('keeps at least 10 direct sets for a priority muscle that has them now', () => {
    // 12 chest sets a week, then 11, then 9
    const chest = plan.map((p) => (p.exercise_id === 'bench_press' ? { ...p, sets: 6 } : p))
    const fewer = [make('edit', 4, 'incline_db_press', { sets: 2 }), make('edit', 4, 'chest_fly', { sets: 1 })]
    expect(checkChanges(fewer, input({ planItems: chest }))).toEqual([null, expect.stringContaining('only 9 chest sets')])
    expect(checkChanges(fewer, input({ planItems: chest, settings: { ...settings, priority_muscles: [] } }))).toEqual([null, null])
    const low = plan.map((p) => (p.exercise_id === 'bench_press' ? { ...p, sets: 1 } : p))
    expect(checkChanges(fewer.slice(0, 1), input({ planItems: low }))).toEqual([null])
  })
  it('takes one change per exercise, and brings the second back when the first is off', () => {
    const two = [make('edit', 4, 'hammer_curl', { sets: 4 }), make('remove', 4, 'hammer_curl')]
    expect(checkChanges(two, input())[1]).toContain('Another change')
    expect(checkChanges(two, input(), new Set([0]))).toEqual([null, null])
  })
  it('accepted changes always give a week that passes', () => {
    const many = [make('add', 4, 'face_pull', { sets: 6 }), make('add', 4, 'cable_crunch', { sets: 6 }), make('add', 2, 'face_pull'), make('remove', 4, 'chest_fly'), make('remove', 1, 'bench_press'), swap(1, 'incline_db_curl', 'lateral_raise')]
    const kept = many.filter((_, i) => checkChanges(many, input())[i] === null)
    expect(kept.length).toBeGreaterThan(0)
    expect(checkChanges(kept, input())).toEqual(kept.map(() => null))
  })
})
