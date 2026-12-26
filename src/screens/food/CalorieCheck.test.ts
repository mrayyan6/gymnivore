import { expect, it, vi } from 'vitest'
import { addDays } from '@/lib/dates'

vi.stubGlobal('location', { search: '' }); vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} })
const { calorieCheck } = await import('./CalorieCheck')
const end = '2027-02-14', days = Array.from({ length: 14 }, (_, i) => addDays(end, -13 + i))
const weights = days.map((d) => ({ local_date: d, weight_kg: 70 })), food = days.flatMap((d) => [{ local_date: d, kcal: 1250 }, { local_date: d, kcal: 1250 }])
const settings = { kcal_target: 2500, goal_mode: 'gain' as const }

it('suggests more food when weight stands still for two weeks, then waits', () => {
  expect(calorieCheck(end, { ...settings, kcal_target_set_on: addDays(end, -14) }, food, weights)!.change).toBeGreaterThan(0)
  expect(calorieCheck(end, { ...settings, kcal_target_set_on: addDays(end, -13) }, food, weights)).toBeNull()
  expect(calorieCheck(end, { ...settings, kcal_target: null, kcal_target_set_on: null }, food, weights)).toBeNull()
  expect(calorieCheck(end, { ...settings, kcal_target_set_on: null }, food, [])!.change).toBe(0)
})
