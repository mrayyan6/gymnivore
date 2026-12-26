import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { INPUT } from '@/ai/contract'
import { BASE_PLAN, STARTING_EQUIPMENT } from '@/data/basePlan'
import type { Equipment, PlanItem, SetRow, UserSettings } from '@/data/types'
import { addDays } from '@/lib/dates'
import { closeAccount, db, save, useAccount } from '@/lib/db'
import type { PlanChange } from '@/rules/changes'
import { dayItems } from './edit'
import { goalMonths } from './goalView'
import { coachFacts, coachInput, planInput, type CoachData } from './planInput'
import { applyToPlan } from './store'

const change = (o: Partial<PlanChange> & Pick<PlanChange, 'op' | 'weekday' | 'exercise_id'>): PlanChange => ({ new_exercise_id: null, sets: null, rep_min: null, rep_max: null, why: '', ...o })
const rows = () => db().plan_items.toArray()
const bare = (list: PlanItem[]) => list.map(({ updated_at: _, ...p }) => p).sort((a, b) => a.id.localeCompare(b.id))
let n = 0
beforeEach(async () => {
  closeAccount(); useAccount(`changes${n++}`)
  await save('plan_items', BASE_PLAN.map((p, position) => ({ ...p, id: `p${position}`, position })))
  await db().pending.clear()
})
const mixed = [
  change({ op: 'add', weekday: 4, exercise_id: 'face_pull' }), change({ op: 'remove', weekday: 4, exercise_id: 'chest_fly' }),
  change({ op: 'swap', weekday: 4, exercise_id: 'hammer_curl', new_exercise_id: 'cable_curl' }), change({ op: 'edit', weekday: 1, exercise_id: 'pushdown', sets: 2 }),
]

it('saves every change in one go and queues only those rows', async () => {
  await applyToPlan(mixed)
  expect(dayItems(await rows(), 4).map((p) => p.exercise_id)).toEqual(['incline_db_press', 'chest_supported_row', 'lateral_raise', 'cable_curl', 'overhead_extension', 'face_pull'])
  expect(dayItems(await rows(), 1).at(-1)).toMatchObject({ exercise_id: 'pushdown', sets: 2 })
  expect(await db().pending.count()).toBe(4)
})

it('undo restores the exact old rows, also when a day was numbered again', async () => {
  await save('plan_items', (await rows()).filter((p) => p.weekday === 4).map((p, i) => ({ ...p, position: 95 + i })))
  const before = await rows()
  const undo = await applyToPlan(mixed)
  expect((await rows()).every((p) => p.position <= 100)).toBe(true)
  await undo()
  const after = await rows()
  expect(bare(after.filter((p) => !p.deleted))).toEqual(bare(before))
  // The added row stays as deleted, so the server hears about it too.
  expect(after.filter((p) => p.deleted).map((p) => p.exercise_id)).toEqual(['face_pull'])
})

it('sends the AI only what it needs, in a form the server accepts', async () => {
  const equipment = STARTING_EQUIPMENT.map((type) => ({ type, exercise_ids: [], confirmed: true, deleted: false }) as unknown as Equipment)
  const settings = { training_days: [1, 2, 4, 5], priority_muscles: ['chest'], goal_mode: 'gain', display_name: 'Secret', height_cm: 187 } as unknown as UserSettings
  const sets = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, workout_id: 'w', local_date: addDays('2027-01-04', i * 3), exercise_id: 'lat_pulldown', set_no: 1, weight_kg: 62.5, reps: 10, status: 'done', placeholder: false, deleted: false }) as unknown as SetRow)
  const odd = { ...(await rows())[0], id: 'odd', exercise_id: 'moon_walk' }
  const input = planInput('  More side delts ', { planItems: [...(await rows()), odd], equipment, settings, sets })
  expect(INPUT.plan.safeParse(input).success).toBe(true)
  expect(input).toMatchObject({ text: 'More side delts', priority: ['chest'] })
  expect(input.plan).toHaveLength(BASE_PLAN.length)
  expect(input.allowed).not.toContain('hack_squat')
  expect(input.facts).toBe('Goal: gain muscle.\nDirect sets a week now: chest 10, back 9, shoulders 6, biceps 6, triceps 6, forearms 0, abs 6, legs 29.\nLifts flat: lat_pulldown.')
  expect(JSON.stringify(input)).not.toMatch(/Secret|187|62\.5/)
})

it('tells the coach what the code knows, and nothing private', async () => {
  const equipment = STARTING_EQUIPMENT.map((type) => ({ type, exercise_ids: [], confirmed: true, deleted: false }) as unknown as Equipment)
  const settings = { training_days: [1, 2, 4, 5], day_overrides: {}, priority_muscles: ['chest'], goal_mode: 'gain', display_name: 'Secret', height_cm: 187, comeback_start: '2027-03-01' } as unknown as UserSettings
  const data: CoachData = { date: '2027-02-25', settings, planItems: await rows(), equipment, focuses: [], workouts: [], sets: [] }
  const empty = coachFacts(data)
  expect(empty).toContain('Training starts on Monday 2027-03-01'); expect(empty).toContain('No sets are logged yet')
  const sets = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, workout_id: 'w', local_date: addDays('2027-03-01', i * 3), exercise_id: 'lat_pulldown', set_no: 1, weight_kg: 40 + i, reps: 10, status: 'done', placeholder: false, deleted: false }) as unknown as SetRow)
  const later = coachInput('How am I doing?', Array.from({ length: 9 }, (_, i) => ({ who: 'me' as const, text: `${i}` })), { ...data, date: '2027-03-24', sets })
  expect(later.facts).toMatch(/lat_pulldown: 47 kg on 2027-03-22, improving/); expect(later.history.map((h) => h.text)).toEqual(['3', '4', '5', '6', '7', '8'])
  expect(JSON.stringify(later)).not.toMatch(/Secret|187/)
  expect(INPUT.coach.safeParse(later).success).toBe(true)
})

it('does not offer a month in which a goal would add nothing', () => {
  expect(goalMonths({ comeback_start: '2027-03-01' }, '2027-02-25')).toEqual(['2027-03-01', '2027-04-01'])
  expect(goalMonths({ comeback_start: null }, '2027-02-25')).toEqual(['2027-02-01', '2027-03-01'])
  expect(goalMonths({ comeback_start: '2027-03-01' }, '2027-05-31')).toEqual(['2027-05-01', '2027-06-01'])
})
