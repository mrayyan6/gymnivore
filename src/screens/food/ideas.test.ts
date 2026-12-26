import { describe, expect, it } from 'vitest'
import { BUILT_IN_FOODS } from '@/data/foods'
import { mealIdeas } from './ideas'
import { fromBuiltIn, type Serving } from './logic'

const all = BUILT_IN_FOODS.map(fromBuiltIn)
const mine = (key: string, kcal: number, protein: number): Serving => ({ key, name: key, portion: '1 plate', grams: null, kcal, protein, fat: null, carbs: null, foodId: key, kind: 'mine', words: key })
const keys = (list: ReturnType<typeof mealIdeas>) => list.map((i) => i.foods.map((f) => f.key))

describe('meal ideas', () => {
  it.each([[100, 5], [250, 30], [600, 40], [900, 20], [1500, 80], [2500, 120], [700, 0], [700, null]])('with %d kcal and %s g left, every idea fits', (kcal, protein) => {
    const ideas = mealIdeas(all, kcal, protein)
    expect(ideas.length).toBeGreaterThan(0)
    for (const i of ideas) {
      expect(i.kcal).toBeLessThanOrEqual(kcal)
      expect(i.foods.length).toBeLessThanOrEqual(3)
      expect(new Set(i.foods).size).toBe(i.foods.length)
      expect(i.kcal).toBeCloseTo(i.foods.reduce((n, f) => n + f.kcal, 0))
      expect(i.protein).toBeCloseTo(i.foods.reduce((n, f) => n + f.protein, 0))
      expect(i.foods.some((f) => f.kind === 'ingredient')).toBe(false)
    }
  })
  it('gets closest to the protein left', () => {
    const foods = [mine('a', 200, 10), mine('b', 300, 25), mine('c', 250, 15)]
    expect(keys(mealIdeas(foods, 600, 40))[0]).toEqual(['b', 'c'])
    expect(keys(mealIdeas(foods, 500, 40))[0]).toEqual(['b', 'a'])
    expect(keys(mealIdeas(foods, 200, 40))).toEqual([['a']])
  })
  it('uses up the calories when the protein is done or has no target', () => {
    const foods = [mine('a', 200, 0), mine('b', 700, 30)]
    expect(keys(mealIdeas(foods, 750, 0))[0]).toEqual(['b'])
    expect(keys(mealIdeas(foods, 750, null))[0]).toEqual(['b'])
  })
  it('prefers a saved dish over a built in one that is equally close', () => expect(keys(mealIdeas([...all, mine('my_dish', 450, 40)], 600, 40))[0]).toEqual(['my_dish']))
  it('gives the same answer in any order and does not repeat itself', () => {
    const ideas = keys(mealIdeas(all, 900, 50))
    expect(keys(mealIdeas([...all].reverse(), 900, 50))).toEqual(ideas)
    for (const [i, a] of ideas.entries()) for (const b of ideas.slice(i + 1)) expect(a.filter((k) => b.includes(k)).length).toBeLessThan(2)
  })
  it('does not offer a food alone and again with a small extra', () => {
    const ideas = keys(mealIdeas([...all, mine('my_dish', 420, 32)], 1200, 30))
    expect(ideas[0]).toEqual(['my_dish'])
    expect(ideas.slice(1).flat()).not.toContain('my_dish')
  })
  it('stays quiet when little is left', () => { for (const left of [99, 0, -300]) expect(mealIdeas(all, left, 30)).toEqual([]) })
  it('stays quick with many saved dishes', () => {
    const many = Array.from({ length: 1000 }, (_, i) => mine(`d${i}`, 100 + (i % 300), i % 40))
    const start = performance.now()
    expect(mealIdeas(many, 2500, 100)).toHaveLength(4)
    expect(performance.now() - start).toBeLessThan(1500)
  })
})
