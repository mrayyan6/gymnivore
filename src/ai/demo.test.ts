import { expect, it, vi } from 'vitest'
import { BASE_PLAN, STARTING_EQUIPMENT } from '@/data/basePlan'
import type { PlanItem } from '@/data/types'
import { checkChanges } from '@/rules/changes'
import { OUTPUT, type Task } from './contract'
import { demoAnswer } from './demo'

const answer = async <T extends Task>(task: T) => {
  vi.useFakeTimers()
  const reply = demoAnswer(task)
  await vi.runAllTimersAsync(); vi.useRealTimers()
  const r = await reply
  if (!r.ok) throw new Error(r.error)
  return r.data
}

it('has a sample for every question that looks like a real answer', async () => {
  for (const task of Object.keys(OUTPUT) as Task[]) expect(OUTPUT[task].safeParse(await answer(task)).success, task).toBe(true)
})
it('suggests a change that the example plan allows', async () => {
  const planItems = BASE_PLAN.map((p, i): PlanItem => ({ ...p, id: String(i), user_id: 'u', updated_at: '', deleted: false, position: i }))
  const equipment = STARTING_EQUIPMENT.map((type) => ({ type, exercise_ids: [], confirmed: true, deleted: false }))
  expect(checkChanges((await answer('plan')).changes, { planItems, equipment, settings: { training_days: [1, 2, 4, 5], priority_muscles: [] } })).toEqual([null])
})
