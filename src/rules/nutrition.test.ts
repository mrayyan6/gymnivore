import { describe, expect, it } from 'vitest'
import { addDays } from '@/lib/dates'
import { adjustTarget, ASSUMPTIONS, assumptionsFor, dailyNeeds, readLimited, restingNeeds, suggestTargets, type AdjustInput, type Person } from './nutrition'

const person: Person = { sex: 'male', age: 30, height_cm: 180, weight_kg: 80 }

describe('suggested targets', () => {
  it('adds 4 hours of lifting a week, and 10 percent for a slow gain', () => {
    // 800 + 1125 - 150 + 5, then 1.3 times that and 2.5 x 4 x 80 / 7
    expect(restingNeeds(person)).toBe(1780)
    expect(dailyNeeds(person)).toBeCloseTo(2314 + 800 / 7, 5)
    expect(suggestTargets(person, 'gain')).toEqual({ needs: 2430, kcal: 2650, protein_g: 145 })
    expect(ASSUMPTIONS.activities).toEqual([{ name: 'lifting', met: 3.5, hours: 4 }])
  })
  it('handles the other goals', () => {
    expect(suggestTargets(person, 'maintain')).toMatchObject({ kcal: 2450, protein_g: 145 })
    expect(suggestTargets(person, 'lose')).toMatchObject({ kcal: 2200, protein_g: 175 })
  })
  it('leaves training out for someone who only tracks food', () => {
    const only = assumptionsFor({ food_only: true })
    expect(suggestTargets(person, 'maintain', only)).toEqual({ needs: 2310, kcal: 2300, protein_g: 95 })
    expect(suggestTargets(person, 'lose', only)).toMatchObject({ kcal: 2100, protein_g: 130 })
    for (const s of [{}, { food_only: false }]) expect(suggestTargets(person, 'gain', assumptionsFor(s))).toEqual(suggestTargets(person, 'gain'))
  })
  it('never cuts more than 400', () => {
    const big = { ...person, weight_kg: 200 }
    expect(suggestTargets(big, 'lose').kcal).toBe(Math.round((dailyNeeds(big) - 400) / 50) * 50)
  })
  it('stays inside what the database accepts', () => {
    expect(suggestTargets({ ...person, weight_kg: 350 }, 'gain')).toMatchObject({ kcal: 6000, protein_g: 400 })
  })
  it('never goes below resting needs, even after rounding', () => {
    const still = { ...ASSUMPTIONS, daily: 1, activities: [] }
    expect(suggestTargets(person, 'lose', still).kcal).toBe(1800)
    // 1760 would round down to 1750, and 1730 rounds up by itself
    expect(suggestTargets({ ...person, weight_kg: 78 }, 'maintain', still).kcal).toBe(1800)
    expect(suggestTargets({ ...person, weight_kg: 75 }, 'maintain', still).kcal).toBe(1750)
  })
})

describe('adjusting the target after 14 days', () => {
  const date = '2027-01-24'
  const days = Array.from({ length: 14 }, (_, i) => addDays(date, i - 13))
  const run = (first: number, second: number, o: Partial<AdjustInput> = {}) => adjustTarget({
    date, mode: 'gain', target: 2500, weights: days.map((d, i) => ({ date: d, kg: i < 7 ? first : second })), eaten: days.map((d) => ({ date: d, kcal: 2450 })), ...o,
  })
  it('keeps the target when the pace is right', () => expect(run(60, 60.2)).toMatchObject({ change: 0, reason: 'Your weight went up 0.3 percent this week, which fits your goal.' }))
  it('changes by 100 when a little off and 200 when far off', () => {
    expect(run(60, 60).change).toBe(100)
    expect(run(60, 59.7).change).toBe(200)
    expect(run(60, 60.4).change).toBe(-100)
    expect(run(60, 61).change).toBe(-200)
  })
  it('follows the goal', () => {
    expect(run(60, 60, { mode: 'maintain' }).change).toBe(0)
    expect(run(60, 60, { mode: 'lose' }).change).toBe(-100)
    expect(run(60, 59.7, { mode: 'lose' }).change).toBe(0)
  })
  it('explains the direction for each goal', () => {
    expect(run(60, 60).reason).toBe('Your weight stayed the same, which is slower than planned. Eat a little more.')
    expect(run(60, 61).reason).toBe('Your weight went up 1.7 percent this week, which is faster than planned. Eat a little less.')
    expect(run(60, 60, { mode: 'lose' }).reason).toBe('Your weight stayed the same, which is slower than planned. Eat a little less.')
    expect(run(60, 59, { mode: 'lose' }).reason).toBe('Your weight went down 1.7 percent this week, which is faster than planned. Eat a little more.')
    expect(run(60, 59.7, { mode: 'maintain' }).reason).toContain('keep it steady. Eat a little more.')
    expect(run(60, 60.3, { mode: 'maintain' }).reason).toContain('keep it steady. Eat a little less.')
  })
  it('needs 4 weigh ins in each week, on different days', () => {
    const only = (n: number) => days.flatMap((d, i) => (i < 7 || i >= 14 - n ? [{ date: d, kg: 60 }] : []))
    expect(run(60, 60, { weights: only(4) }).change).toBe(100)
    expect(run(60, 60, { weights: only(3) })).toMatchObject({ change: 0, reason: expect.stringContaining('at least 4 times') })
    expect(run(60, 60, { weights: [...only(3), { date, kg: 60 }, { date: days[8], kg: null }] }).change).toBe(0)
  })
  it('does not blame the target when food was not logged or was far from it', () => {
    expect(run(60, 60, { eaten: [] })).toMatchObject({ change: 0, reason: expect.stringContaining('Log your food') })
    expect(run(60, 60, { eaten: days.map((d) => ({ date: d, kcal: 1900 })) })).toMatchObject({ change: 0, reason: expect.stringContaining('about 1900 calories') })
  })
})

it('reads typed numbers within the database limits', () => {
  expect(readLimited(' 180,5 ', 'height_cm')).toEqual({ value: 180.5 })
  expect(readLimited('2500.4', 'kcal_target')).toEqual({ value: 2500 })
  expect(readLimited('', 'birth_year')).toEqual({ value: null })
  expect(readLimited('30', 'birth_year')).toEqual({ error: 'Enter a number from 1920 to 2015.' })
  expect(readLimited('abc', 'height_cm')).toHaveProperty('error')
})
