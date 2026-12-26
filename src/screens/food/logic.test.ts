import { describe, expect, it } from 'vitest'
import { BUILT_IN_FOODS } from '@/data/foods'
import type { Food, FoodEntry } from '@/data/types'
import { dayTotals, dishFrom, draftFrom, editedEntry, EMPTY_DISH, entriesOn, fromBuiltIn, fromDish, nameTaken, oilChange, parseNumber, pickDate, recentFoods, repeatDraft, scaled, search, validEntry, kcalColour } from './logic'

const row = { user_id: 'u', updated_at: '', deleted: false }
const dish = (o: Partial<Food> = {}): Food => ({ ...row, id: 'd1', name: 'Omelette', portion_label: '1 plate', grams: 150, kcal: 300, protein_g: 20, carbs_g: 4, fat_g: 22, ...o })
const entry = (o: Partial<FoodEntry> = {}): FoodEntry => ({ ...row, id: 'e1', local_date: '2026-12-24', name: 'Omelette', food_id: null, quantity: 1, kcal: 300, kcal_low: null, kcal_high: null, protein_g: 20, source: 'saved', photo_path: null, eaten_at: '2026-12-24T08:00:00.000Z', ...o })
const all = BUILT_IN_FOODS.map(fromBuiltIn)
const biryani = all.find((s) => s.key === 'meat_biryani')!

describe('portions and oil', () => {
  it('turns 100 g values into one portion', () => expect(biryani).toMatchObject({ kcal: 435, protein: 25.5, fat: 20.4, foodId: null }))
  it('scales by quantity and counts the oil once per portion', () => {
    expect(draftFrom(biryani, 1.5)).toMatchObject({ name: 'Meat biryani', quantity: 1.5, kcal: 652.5, source: 'saved', food_id: null })
    expect(draftFrom(biryani, 2, 'heavy')).toMatchObject({ name: 'Meat biryani (heavy oil)', kcal: 1110, protein_g: 51 })
    expect(draftFrom(biryani, 0.5, 'light')).toMatchObject({ name: 'Meat biryani (light oil)', kcal: 157.5 })
  })
  it('moves the fat with the oil, and keeps unknown as unknown', () => {
    expect(draftFrom(biryani, 1).fat_g).toBeCloseTo(20.4); expect(draftFrom(biryani, 1).carbs_g).toBeCloseTo(36.6)
    expect(draftFrom(biryani, 2, 'heavy').fat_g).toBeCloseTo((20.4 + 120 / 9) * 2)
    expect(draftFrom(fromDish(dish({ fat_g: 5 })), 1, 'light').fat_g).toBeCloseTo(0)
    expect(draftFrom(fromDish(dish({ fat_g: null, carbs_g: null })), 1, 'heavy')).toMatchObject({ fat_g: null, carbs_g: null })
    expect(oilChange(fromDish(dish({ barcode: '5449000000996' })), 'heavy')).toBe(0)
  })
  it('never removes more than the fat, or what the protein leaves when fat is unknown', () => {
    expect(oilChange(fromDish(dish({ fat_g: 5 })), 'light')).toBe(-45)
    expect(oilChange(fromDish(dish({ fat_g: null, kcal: 120 })), 'light')).toBe(-40)
    expect(oilChange(fromDish(dish({ fat_g: null, kcal: 400 })), 'light')).toBe(-120)
  })
  it('ignores oil for foods that are not cooked dishes', () => expect(draftFrom(all.find((s) => s.key === 'banana')!, 1, 'heavy')).toMatchObject({ name: 'Banana', kcal: 105 }))
})

it('searches by every word, also local names', () => {
  expect(search(all, 'biryani veg').map((s) => s.key)).toEqual(['vegetable_biryani'])
  expect(search(all, ' ANDA ').map((s) => s.key)).toEqual(['boiled_egg', 'fried_egg', 'egg_white', 'omelette_oil'])
  expect(search(all, 'chicken b')[0].key).toBe('chicken_breast')
  expect(search(all, '')).toHaveLength(all.length)
  expect(search(all, 'pizza')[0].key).toBe('cheese_pizza')
  expect(search(all, 'sushi')).toEqual([])
})

it('reads typed numbers', () => {
  expect(['', ' ', '7', '1.5', '1,5', '.5', '1,200', '2.'].map(parseNumber)).toEqual([null, null, 7, 1.5, 1.5, 0.5, 1200, 2])
  for (const bad of ['abc', '-5', '1e3', '0x10', '1.2.3', '5 g']) expect(parseNumber(bad)).toBeNaN()
})

describe('limits', () => {
  const ok = draftFrom(biryani, 1)
  it('rounds to what the database keeps', () => expect(validEntry({ ...ok, name: ' Rice ', quantity: 0.3333, kcal: 10.06, protein_g: 1.23 })).toMatchObject({ name: 'Rice', quantity: 0.33, kcal: 10.1, protein_g: 1.2 }))
  it('never rounds a tiny amount to zero', () => expect(validEntry({ ...ok, quantity: 0.001 }).quantity).toBe(0.01))
  it.each([{ name: ' ' }, { name: 'x'.repeat(201) }, { quantity: 0 }, { quantity: 101 }, { quantity: NaN }, { kcal: -1 }, { kcal: 10_001 }, { kcal: NaN }, { protein_g: 1001 }])('refuses %j', (bad) => expect(() => validEntry({ ...ok, ...bad })).toThrow())
  it('checks a typed dish', () => {
    const text = { ...EMPTY_DISH, name: 'Daal', kcal: '250', protein: '12' }
    expect(dishFrom(text)).toEqual({ name: 'Daal', portion_label: '1 portion', grams: null, kcal: 250, protein_g: 12, carbs_g: null, fat_g: null })
    expect(dishFrom({ ...text, carbs: '30', fat: '9,5' })).toMatchObject({ carbs_g: 30, fat_g: 9.5 })
    expect(() => dishFrom({ ...text, fat: 'x' })).toThrow('Fat')
    expect(() => dishFrom({ ...text, kcal: '' })).toThrow('Enter the calories')
    expect(() => dishFrom({ ...text, protein: '' })).toThrow('Enter the protein')
    expect(() => dishFrom({ ...text, grams: 'abc' })).toThrow('Grams')
    expect(() => dishFrom({ ...text, name: 'x'.repeat(101) })).toThrow('shorter name')
  })
  it('spots a dish name that is already used', () => {
    expect(nameTaken([dish()], ' omelette')).toBe(true)
    expect(nameTaken([dish()], 'Omelette', 'd1')).toBe(false)
  })
})

describe('editing an entry', () => {
  const e = entry({ quantity: 2, kcal: 600, kcal_low: 500, kcal_high: 700, protein_g: 40, source: 'photo', photo_path: 'p' })
  it('scales the saved totals and the range', () => expect(scaled(e, 3)).toEqual({ kcal: 900, kcal_low: 750, kcal_high: 1050, protein_g: 60, carbs_g: null, fat_g: null }))
  it('scales and edits carbs and fat too', () => {
    expect(scaled({ ...e, carbs_g: 10, fat_g: 44 }, 3)).toMatchObject({ carbs_g: 15, fat_g: 66 })
    expect(editedEntry(e, { name: 'A', quantity: '2', kcal: '600', protein: '40', carbs: '12', fat: '' })).toMatchObject({ carbs_g: 12, fat_g: null })
  })
  it('keeps the range only while the calories follow the amount', () => {
    expect(editedEntry(e, { name: 'Omelette', quantity: '1', kcal: '300', protein: '20', carbs: '', fat: '' })).toMatchObject({ quantity: 1, kcal: 300, kcal_low: 250, kcal_high: 350, source: 'photo', photo_path: 'p' })
    expect(editedEntry(e, { name: 'Omelette', quantity: '1', kcal: '320', protein: '20', carbs: '', fat: '' })).toMatchObject({ kcal: 320, kcal_low: null, kcal_high: null })
  })
  it('allows unknown calories to stay unknown, but not known ones to be cleared', () => {
    expect(editedEntry(entry({ kcal: null }), { name: 'A', quantity: '1', kcal: '', protein: '20', carbs: '', fat: '' }).kcal).toBeNull()
    expect(() => editedEntry(e, { name: 'A', quantity: '1', kcal: '', protein: '20', carbs: '', fat: '' })).toThrow('Enter the calories')
    expect(() => editedEntry(e, { name: 'A', quantity: '', kcal: '1', protein: '20', carbs: '', fat: '' })).toThrow('portions')
  })
})

it('adds up a day and counts entries with missing numbers', () => {
  expect(dayTotals([entry(), entry({ kcal: null }), entry({ protein_g: null, kcal: 50 })])).toEqual({ kcal: 350, protein: 40, carbs: 0, fat: 0, partly: 3, unknown: 2 })
  expect(dayTotals([entry({ carbs_g: 30, fat_g: 5 }), entry({ carbs_g: 0, fat_g: 0 }), entry()])).toMatchObject({ carbs: 30, fat: 5, partly: 1, unknown: 0 })
  expect(dayTotals([])).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0, partly: 0, unknown: 0 })
})
it('orders a day by time, with unknown times last', () => {
  const list = [entry({ id: 'c', eaten_at: null }), entry({ id: 'b', eaten_at: '2026-12-24T12:00:00Z' }), entry({ id: 'a' }), entry({ id: 'x', local_date: '2026-12-23' })]
  expect(entriesOn(list, '2026-12-24').map((e) => e.id)).toEqual(['a', 'b', 'c'])
})
it('lists each recent food once, newest first, and repeats it without the photo', () => {
  const list = [entry({ id: 'old', local_date: '2026-12-20', kcal: 100 }), entry({ id: 'new', name: 'omelette', photo_path: 'p', source: 'photo' }), entry({ id: 'b', name: 'Banana', local_date: '2026-12-22' }), entry({ id: 'n', name: 'Unknown', kcal: null })]
  expect(recentFoods(list).map((e) => e.id)).toEqual(['new', 'b'])
  expect(recentFoods(list, 1)).toHaveLength(1)
  expect(repeatDraft(list[1])).toMatchObject({ kcal: 300, photo_path: null, source: 'saved' })
})
it('takes only a real date that is not in the future', () => {
  const now = '2026-12-24'
  expect(pickDate('2026-12-20', now)).toBe('2026-12-20')
  for (const bad of [null, '', '2026-02-30', '2026-13-01', 'abc', '2026-12-25', '2026-1-1']) expect(pickDate(bad, now)).toBe(now)
})

it('colours the calories red below the range, yellow inside it and black above it', () => {
  expect([0, 2299, 2300, 2500, 2700, 2701].map((eaten) => kcalColour(eaten, 2500).slice(11, -1))).toEqual(['low', 'low', 'in', 'in', 'in', 'over'])
})
