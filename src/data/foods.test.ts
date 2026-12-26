import { describe, expect, it } from 'vitest'
import { BUILT_IN_FOODS } from './foods'

describe('built in foods', () => {
  it('has unique ids and names', () => {
    expect(new Set(BUILT_IN_FOODS.map((f) => f.id)).size).toBe(BUILT_IN_FOODS.length)
    expect(new Set(BUILT_IN_FOODS.map((f) => f.name)).size).toBe(BUILT_IN_FOODS.length)
  })
  it('takes every cooked dish from USDA', () => {
    expect(BUILT_IN_FOODS.filter((f) => f.kind === 'dish')).toHaveLength(19)
    expect(BUILT_IN_FOODS.filter((f) => f.kind === 'dish' && f.source !== 'usda')).toEqual([])
  })
  it('has enough foods, and keeps the first ones first for the AI', () => {
    expect(BUILT_IN_FOODS.length).toBeGreaterThan(150)
    expect(BUILT_IN_FOODS.slice(0, 38).every((f) => f.source === 'standard' && f.kind !== 'dish')).toBe(true)
  })
  // Fibre counts as carbs but gives less energy, so fruit and nuts are up to about 12 percent off.
  it.each(BUILT_IN_FOODS.map((f) => [f.name, f] as const))('%s: calories match 4, 4 and 9 per gram', (_, f) => {
    const sum = f.protein * 4 + f.carbs * 4 + f.fat * 9
    expect(Math.abs(sum - f.kcal)).toBeLessThanOrEqual(Math.max(15, f.kcal * 0.15))
    expect(f.protein + f.carbs + f.fat).toBeLessThanOrEqual(100)
    expect(f.grams).toBeGreaterThan(0)
  })
})
