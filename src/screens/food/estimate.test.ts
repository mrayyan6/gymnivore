import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { INPUT, type AiOutput } from '@/ai/contract'
import type { Food } from '@/data/types'
import { closeAccount, db, useAccount } from '@/lib/db'
import { ANSWER_MAX, countUnknown, ideaItems, listTotals, matchingDish, mealsInput, portionText, rangeText, readAnswer, setAmount, TEXT_MAX, toSave, totals, typeGrams, typeKcal, typeProtein, WISH_MAX, withAnswer, withDish, type Item } from './estimate'
import { addDishes, addEntries } from './store'

type Answer = AiOutput<'food'>
const biryani: Answer['items'][number] = { name: 'Chicken biryani', portion: '1 full plate', grams: 350, kcal_low: 480, kcal: 580, kcal_high: 740, protein_g: 26, carbs_g: 72, fat_g: 20, assumption: 'Normal oil' }
const answer = (o: Partial<Answer> = {}): Answer => ({ items: [biryani], question: null, problem: 'none', ...o })
const one = (o: Partial<typeof biryani> = {}): Item => { const r = readAnswer(answer({ items: [{ ...biryani, ...o }] })); if (!r.ok) throw new Error(r.error); return r.items[0] }
const dish = (o: Partial<Food> = {}): Food => ({ user_id: 'u', updated_at: '', deleted: false, id: 'd1', name: 'Chicken Biryani', portion_label: '1 plate', grams: 300, kcal: 450, protein_g: 24, carbs_g: null, fat_g: null, ...o })

describe('reading the answer', () => {
  it('gives a list to check', () => {
    expect(readAnswer(answer({ question: ' How many pieces? ' }))).toMatchObject({ ok: true, question: 'How many pieces?', blurry: false, items: [{ name: 'Chicken biryani', amount: 1, keep: false, text: { grams: '350', kcal: '580', protein: '26' } }] })
  })
  it('says what to do when there is nothing to check', () => {
    expect(readAnswer(answer({ problem: 'not_food' }))).toMatchObject({ ok: false, error: expect.stringContaining('no food') })
    expect(readAnswer(answer({ items: [], problem: 'blurry' }))).toMatchObject({ ok: false, error: expect.stringContaining('blurry') })
    expect(readAnswer(answer({ items: [], question: ' ' }))).toMatchObject({ ok: false })
  })
  it('keeps a question without foods, and a list from a blurry photo', () => {
    expect(readAnswer(answer({ items: [], question: 'What was in the bowl?' }))).toMatchObject({ ok: true, items: [], question: 'What was in the bowl?' })
    expect(readAnswer(answer({ problem: 'blurry' }))).toMatchObject({ ok: true, blurry: true })
  })
  it('repairs a range that does not hold the estimate, and a missing weight', () => {
    expect(one({ kcal_low: 600, kcal_high: 500, grams: 0 }).one).toMatchObject({ low: 580, high: 580, grams: null })
  })
})

describe('the answer to a question', () => {
  it('is added to the text', () => {
    expect(withAnswer('biryani', 'How many pieces?', ' two ')).toBe('biryani\nHow many pieces? two')
    expect(withAnswer('', 'How many pieces?', 'two')).toBe('How many pieces? two')
  })
  it.each([0, 300, 420, TEXT_MAX])('always fits what the server accepts, with %i letters before it', (n) => {
    const said = 'z'.repeat(ANSWER_MAX)
    const text = withAnswer('a'.repeat(n), 'q'.repeat(200), said)
    expect(text.endsWith(said)).toBe(true)
    expect(INPUT.food.safeParse({ photo: null, text, oil: 'normal' }).success).toBe(true)
  })
})

describe('changing a food', () => {
  it('sets portions from the estimate, not on top of the last tap', () => {
    const twice = setAmount(setAmount(one(), 2), 2)
    expect(totals(twice)).toEqual({ grams: 700, kcal: 1160, low: 960, high: 1480, protein: 52, carbs: 144, fat: 40 })
    expect(twice.text).toEqual({ grams: '700', kcal: '1160', protein: '52' })
    expect(totals(setAmount(twice, 0.5)).kcal).toBe(290)
  })
  it('scales everything with the grams, also while they are being typed', () => {
    const typed = ['', '1', '17', '175'].reduce(typeGrams, one())
    expect(typed.text).toEqual({ grams: '175', kcal: '290', protein: '13' })
    expect(totals(typed).low).toBeCloseTo(240); expect(totals(typed).high).toBeCloseTo(370)
    expect(typed.amount).toBe(1)
    expect(totals(typeGrams(setAmount(one(), 2), '350')).kcal).toBeCloseTo(580)
  })
  it.each(['', '0', 'abc', '-5'])('leaves the numbers alone when the grams are "%s", and does not save', (grams) => {
    const i = typeGrams(one(), grams)
    expect(totals(i).kcal).toBe(580)
    expect(() => toSave([i], 'text', [])).toThrow('Chicken biryani: Enter the grams')
  })
  it('drops the range once the calories are typed, but not for protein', () => {
    const i = typeProtein(setAmount(one(), 2), '60')
    expect(totals(i)).toMatchObject({ low: 960, high: 1480, protein: 60 })
    expect(totals(typeKcal(i, '900'))).toMatchObject({ kcal: 900, low: null, high: null, protein: 60 })
    expect(totals(setAmount(typeKcal(i, '900'), 1)).kcal).toBe(450)
  })
  it('refuses calories or protein that are not numbers', () => {
    expect(() => toSave([typeKcal(one(), '')], 'text', [])).toThrow('Enter the calories')
    expect(() => toSave([typeProtein(one(), 'x')], 'text', [])).toThrow('Enter the protein')
  })
  it('describes portions and ranges in words', () => {
    expect(portionText(one())).toBe('1 full plate, 350 g')
    expect(portionText(setAmount(one(), 1.5))).toBe('1.5 portions of 1 full plate, 525 g')
    expect(rangeText(480, 1740)).toBe('480 to 1,740 kcal')
    expect(rangeText(100, 100.2)).toBeNull()
    expect(rangeText(null, 5)).toBeNull()
  })
})

describe('saved dishes', () => {
  it('are found by a plain match on the name', () => {
    const named = (name: string) => one({ name })
    expect(matchingDish([dish()], named('chicken biryani (homemade)'))?.id).toBe('d1')
    expect(matchingDish([dish({ name: 'Roti' })], named('Rotis'))?.id).toBe('d1')
    expect(matchingDish([dish()], named('Biryani'))).toBeNull()
    expect(matchingDish([dish({ name: '...' })], named('()'))).toBeNull()
  })
  it('replace the estimate, with as many portions as the weight says', () => {
    const i = withDish(typeGrams(one(), '600'), dish())
    expect(i).toMatchObject({ name: 'Chicken Biryani', amount: 2, foodId: 'd1' })
    expect(toSave([i], 'photo', [dish()]).drafts[0]).toMatchObject({ food_id: 'd1', quantity: 2, kcal: 900, kcal_low: null, kcal_high: null, protein_g: 48, source: 'saved' })
    expect(totals(i.before!).grams).toBeCloseTo(600)
    expect(matchingDish([dish()], i)).toBeNull()
  })
  it('keep the chosen portions when a weight is missing', () => {
    expect(withDish(setAmount(one(), 2), dish({ grams: null })).amount).toBe(2)
    expect(withDish(one({ grams: 0 }), dish()).amount).toBe(1)
  })
  it('ask how many when a weight is missing, and save that many', () => {
    const [roti] = ideaItems({ title: '', note: '', items: [{ name: 'Roti', amount: '2', kcal: 240, protein_g: 8, carbs_g: 48, fat_g: 1 }] })
    const mine = dish({ name: 'Roti', portion_label: '1 roti', grams: 60, kcal: 120, protein_g: 4 })
    expect(countUnknown(withDish(roti, mine))).toBe(true)
    expect(countUnknown(withDish(one(), dish()))).toBe(false)
    expect(toSave([setAmount(withDish(roti, mine), 3)], 'text', [mine]).drafts[0]).toMatchObject({ quantity: 3, kcal: 360, protein_g: 12, food_id: 'd1' })
  })
  it('grams then change how many portions, not the dish', () => expect(typeGrams(withDish(one(), dish()), '450')).toMatchObject({ amount: expect.closeTo(1.5), one: { kcal: 450, grams: 300 } }))
})

describe('saving', () => {
  it('keeps the range and says where it came from', () => {
    expect(toSave([setAmount(one(), 2)], 'photo', [])).toEqual({ dishes: [], drafts: [{ name: 'Chicken biryani', food_id: null, quantity: 2, kcal: 1160, kcal_low: 960, kcal_high: 1480, protein_g: 52, carbs_g: 144, fat_g: 40, source: 'photo', photo_path: null }] })
    expect(toSave([one()], 'text', []).drafts[0].source).toBe('text')
  })
  it('saves a dish as one portion and links the entry to it', () => {
    const i = { ...setAmount(one(), 2), keep: true }
    const { drafts, dishes } = toSave([i], 'photo', [])
    expect(dishes).toEqual([{ id: i.id, dish: { name: 'Chicken biryani', portion_label: '1 full plate', grams: 350, kcal: 580, protein_g: 26, carbs_g: 72, fat_g: 20 } }])
    expect(drafts[0]).toMatchObject({ food_id: i.id, kcal: 1160 })
  })
  it('stays inside the database limits', () => {
    const big = toSave([setAmount(one({ kcal: 5000, kcal_high: 9000, protein_g: 400 }), 2)], 'text', []).drafts[0]
    expect(big).toMatchObject({ kcal: 10_000, kcal_high: 10_000 })
    expect(() => toSave([setAmount(one({ kcal: 9000 }), 2)], 'text', [])).toThrow('Calories')
    expect(toSave([{ ...one({ grams: 9000 }), keep: true }], 'text', []).dishes[0].dish.grams).toBeNull()
    expect(() => toSave([one(), one({ name: ' ' })], 'text', [])).toThrow('Food 2: Give it a name.')
  })
  it('refuses a dish name that is taken, also inside the list', () => {
    expect(() => toSave([{ ...one(), keep: true }], 'text', [dish()])).toThrow('already have a dish')
    expect(() => toSave([{ ...one(), keep: true }, { ...one({ name: 'chicken Biryani' }), keep: true }], 'text', [])).toThrow('already have a dish')
  })
  it('can be tried again after a failure without a second copy of the dish', async () => {
    closeAccount(); useAccount('estimate')
    const items = [{ ...one(), keep: true }]
    await addDishes(toSave(items, 'text', []).dishes)
    const again = toSave(items, 'text', await db().foods.toArray())
    await addDishes(again.dishes)
    const [id] = await addEntries('2026-12-20', again.drafts)
    expect(await db().foods.count()).toBe(1)
    expect(await db().food_entries.get(id)).toMatchObject({ food_id: items[0].id, kcal_low: 480, kcal_high: 740, source: 'text', photo_path: null })
  })
})

describe('meal ideas from the AI', () => {
  const many = Array.from({ length: 200 }, (_, n) => dish({ id: `d${n}`, name: 'x'.repeat(100), portion_label: 'y'.repeat(60), updated_at: `2026-01-01T00:00:00.${String(n).padStart(3, '0')}Z` }))
  it('sends what the server accepts', () => {
    const input = mealsInput(many, 900, null, 'w'.repeat(400))
    expect(INPUT.meals.safeParse(input).success).toBe(true)
    expect(input.wish).toContain('No protein target')
    expect(input.wish.startsWith('w'.repeat(WISH_MAX))).toBe(true)
  })
  it('sends the goal, and the server also works without one', () => {
    const input = mealsInput([dish()], 900, 20, '', 'lose')
    expect(INPUT.meals.parse(input).goal).toBe('lose')
    const { goal: _, ...older } = input
    expect(INPUT.meals.safeParse(older).success).toBe(true)
  })
  it('sends dishes and built in foods, without plain ingredients', () => {
    const { foods, protein_left } = mealsInput([dish()], 900, -5, '')
    expect(foods[0]).toEqual({ name: 'Chicken Biryani', portion: '1 plate', kcal: 450, protein_g: 24 })
    expect(foods.map((f) => f.name)).toContain('Banana')
    expect(foods.map((f) => f.name)).not.toContain('Ghee')
    expect(protein_left).toBe(0)
    // Meat biryani is also built in, and the saved one stands in for it.
    const names = (list: Food[]) => mealsInput(list, 900, 20, '').foods.filter((f) => f.name.toLowerCase() === 'meat biryani').map((f) => f.kcal)
    expect(names([])).toEqual([435]); expect(names([dish({ name: 'meat Biryani' })])).toEqual([450])
  })
  it('turns an idea into a list to check', () => {
    const items = ideaItems({ title: 'Eggs and roti', note: '', items: [{ name: 'Boiled eggs', amount: '3', kcal: 230, protein_g: 19, carbs_g: 2, fat_g: 16 }, { name: 'Roti', amount: '2', kcal: 240, protein_g: 8, carbs_g: 48, fat_g: 1 }] })
    expect(listTotals(items)).toEqual({ kcal: 470, protein: 27 })
    expect(items[0].portion).toBe('3 pieces')
    expect(toSave(items, 'text', []).drafts[1]).toMatchObject({ name: 'Roti', quantity: 1, kcal: 240, kcal_low: null, source: 'text' })
  })
})
