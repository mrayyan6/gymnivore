import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { BASE_PLAN } from '@/data/basePlan'
import type { FocusChange, PlanItem } from '@/data/types'
import { closeAccount, db, save, useAccount } from '@/lib/db'
import { activeFocus } from '@/rules/plan'
import { absNote, goalEffect, replaceGoal } from './goalView'

const plan = BASE_PLAN.map((p, i): PlanItem => ({ ...p, id: String(i), user_id: 'u', updated_at: '', deleted: false, position: i }))
const abs: FocusChange[] = [{ weekday: 2, exercise_id: 'cable_crunch', sets: 3, rep_min: 12, rep_max: 15 }, { weekday: 5, exercise_id: 'leg_raise', sets: 3, rep_min: 12, rep_max: 15 }]

it('shows the week before and after a goal', () => {
  expect(goalEffect(abs, plan, [1, 2, 4, 5])).toEqual({
    muscles: [{ muscle: 'abs', before: 6, after: 12 }],
    days: [{ weekday: 2, before: 48, after: 54 }, { weekday: 5, before: 46, after: 51 }],
    week: { before: 72, after: 78 },
  })
  expect(goalEffect(abs, plan, [2]).week).toEqual({ before: 18, after: 21 })
  const roomy = [...abs, { weekday: 2, exercise_id: 'leg_curl', sets: 2, rep_min: 10, rep_max: 12, cut: true as const }]
  expect(goalEffect(roomy, plan, [2])).toEqual({
    muscles: [{ muscle: 'abs', before: 3, after: 6 }, { muscle: 'legs', before: 15, after: 14 }],
    days: [{ weekday: 2, before: 48, after: 51 }], week: { before: 18, after: 20 },
  })
})

it('keeps one active goal per month', async () => {
  closeAccount(); useAccount('goal')
  const goal = { month: '2027-02-01', request_text: '', muscles: ['abs' as const], changes: abs, summary: 'First' }
  for (const next of [goal, { ...goal, month: '2027-03-01', summary: 'March' }, { ...goal, summary: 'Second' }]) await save('focuses', replaceGoal(await db().focuses.toArray(), next))
  const all = await db().focuses.toArray()
  expect(all.map((f) => `${f.summary} ${f.status}`).sort()).toEqual(['First cancelled', 'March active', 'Second active'])
  expect(activeFocus(all, '2027-02-10')?.summary).toBe('Second')
})

it('is plain about abs and calories', () => {
  expect(absNote('gain')).toContain('not cut, because your goal is more muscle')
  expect(absNote('lose')).not.toContain('not cut')
})
