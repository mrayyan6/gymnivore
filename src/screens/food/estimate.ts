import type { AiInput, AiOutput } from '@/ai/contract'
import { BUILT_IN_FOODS, NOT_A_MEAL } from '@/data/foods'
import type { Food, UserSettings } from '@/data/types'
import { fromBuiltIn, fromDish, InputError, nameTaken, parseNumber, round, validDish, validEntry, whole, type Dish, type Draft, type Serving } from './logic'

/** Numbers for one portion. grams is null when nobody knows the weight. */
interface One { grams: number | null; kcal: number; low: number | null; high: number | null; protein: number; carbs: number | null; fat: number | null }
/** One food the AI suggested, while the user is still checking it. */
export interface Item {
  id: string; name: string; portion: string; assumption: string
  one: One
  /** How many portions were eaten */
  amount: number
  /** What the boxes show. Totals for the amount, kept as text so half typed numbers are fine. */
  text: { grams: string; kcal: string; protein: string }
  /** Also save it as a dish */
  keep: boolean
  /** Set while the numbers come from a saved dish. before holds the estimate, to go back to. */
  foodId: string | null; before: Item | null
}
export type EstimateSource = 'photo' | 'text'

export const TEXT_MAX = 500
export const ANSWER_MAX = 100
export const WISH_MAX = 150
const KCAL_MAX = 10_000

const times = (n: number | null, by: number) => (n === null ? null : n * by)
const boxes = (one: One, amount: number): Item['text'] => ({ grams: one.grams === null ? '' : String(round(one.grams * amount, 1)), kcal: String(Math.round(one.kcal * amount)), protein: String(round(one.protein * amount, 1)) })
const item = (name: string, portion: string, assumption: string, one: One): Item => ({
  id: crypto.randomUUID(), name: name.trim(), portion: portion.trim() || '1 portion', assumption: assumption.trim(), one, amount: 1, text: boxes(one, 1), keep: false, foodId: null, before: null,
})

export type FoodAnswer = { ok: true; items: Item[]; question: string | null; blurry: boolean } | { ok: false; error: string }
/** Turns the AI answer into a list to check, or into a sentence that says what to do next. */
export function readAnswer({ items, question, problem }: AiOutput<'food'>): FoodAnswer {
  if (problem === 'not_food') return { ok: false, error: 'The AI found no food there. Try another photo, or describe what you ate.' }
  const asks = question?.trim() || null
  if (!items.length && !asks) return { ok: false, error: problem === 'blurry' ? 'The photo is too blurry. Take another one, or describe what you ate.' : 'The AI could not tell what this is. Add a few more words and try again.' }
  return {
    ok: true, question: asks, blurry: problem === 'blurry',
    items: items.map((i) => item(i.name, i.portion, i.assumption, { grams: i.grams > 0 ? i.grams : null, kcal: i.kcal, low: Math.min(i.kcal_low, i.kcal), high: Math.max(i.kcal_high, i.kcal), protein: i.protein_g, carbs: i.carbs_g ?? null, fat: i.fat_g ?? null })),
  }
}

/** Adds the answer to the text. When it gets too long, the question is cut first and the answer never. */
export function withAnswer(text: string, question: string, answer: string): string {
  const said = answer.trim().slice(0, ANSWER_MAX)
  const before = text.trim().slice(0, TEXT_MAX - said.length - 1)
  const room = TEXT_MAX - before.length - said.length - 2
  return [before, `${question.trim().slice(0, Math.max(0, room))} ${said}`.trim()].filter(Boolean).join('\n')
}

export function totals({ one, amount }: Item) {
  return { grams: times(one.grams, amount), kcal: one.kcal * amount, low: times(one.low, amount), high: times(one.high, amount), protein: one.protein * amount, carbs: times(one.carbs, amount), fat: times(one.fat, amount) }
}
export const listTotals = (items: Item[]) => items.map(totals).reduce((sum, t) => ({ kcal: sum.kcal + t.kcal, protein: sum.protein + t.protein }), { kcal: 0, protein: 0 })
export function portionText(i: Item) {
  const grams = totals(i).grams
  return `${i.amount === 1 ? '' : `${round(i.amount, 2)} portions of `}${i.portion}${grams === null ? '' : `, ${whole(grams)} g`}`
}
export function rangeText(low: number | null, high: number | null) {
  return low === null || high === null || Math.round(low) === Math.round(high) ? null : `${whole(low)} to ${whole(high)} kcal`
}

export const setAmount = (i: Item, amount: number): Item => ({ ...i, amount, text: boxes(i.one, amount) })
/** Grams correct the size of one portion. A saved dish keeps its portion, so there they change how many. */
export function typeGrams(i: Item, grams: string): Item {
  const n = parseNumber(grams)
  if (i.one.grams === null || n === null || !(n > 0)) return { ...i, text: { ...i.text, grams } }
  const by = n / (i.one.grams * i.amount)
  const next = i.foodId ? setAmount(i, i.amount * by)
    : setAmount({ ...i, one: { grams: i.one.grams * by, kcal: i.one.kcal * by, low: times(i.one.low, by), high: times(i.one.high, by), protein: i.one.protein * by, carbs: times(i.one.carbs, by), fat: times(i.one.fat, by) } }, i.amount)
  return { ...next, text: { ...next.text, grams } }
}
/** The range belongs to the estimate, so it goes away once the calories are typed in by hand. */
export function typeKcal(i: Item, kcal: string): Item {
  const n = parseNumber(kcal)
  const one = n === null || !(n >= 0) ? i.one : { ...i.one, kcal: n / i.amount, low: null, high: null }
  return { ...i, one, text: { ...i.text, kcal } }
}
export function typeProtein(i: Item, protein: string): Item {
  const n = parseNumber(protein)
  const one = n === null || !(n >= 0) ? i.one : { ...i.one, protein: n / i.amount }
  return { ...i, one, text: { ...i.text, protein } }
}

/** "Rotis" and "roti (plain)" both become "roti". */
const plainName = (name: string) => name.toLowerCase().replace(/\(.*?\)/g, ' ').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map((w) => (w.length > 3 && !w.endsWith('ss') ? w.replace(/s$/, '') : w)).join(' ')
export function matchingDish(foods: Food[], i: Item): Food | null {
  const name = plainName(i.name)
  return i.foodId || !name ? null : foods.find((f) => f.id !== i.id && plainName(f.name) === name) ?? null
}
/** Takes the saved numbers. With both weights known, it also works out how many saved portions this is. */
export function withDish(i: Item, dish: Food): Item {
  const grams = totals(i).grams
  const amount = grams && dish.grams ? Math.min(100, Math.max(0.01, round(grams / dish.grams, 2))) : i.amount
  const one = { grams: dish.grams || null, kcal: dish.kcal, low: null, high: null, protein: dish.protein_g, carbs: dish.carbs_g, fat: dish.fat_g }
  return setAmount({ ...i, name: dish.name, portion: dish.portion_label, one, keep: false, foodId: dish.id, before: i }, amount)
}
/** Without both weights, nobody knows how many saved portions the estimate was. The user has to say. */
export const countUnknown = (i: Item) => i.before !== null && !(i.before.one.grams && i.one.grams)

function check({ one, text }: Item) {
  if (one.grams !== null && !((parseNumber(text.grams) ?? 0) > 0)) throw new InputError('Enter the grams, or tap a portion button.')
  for (const [name, value] of [['calories', text.kcal], ['protein', text.protein]]) {
    const n = parseNumber(value)
    if (n === null || Number.isNaN(n)) throw new InputError(`Enter the ${name} as a number.`)
  }
}
function toDraft(i: Item, source: EstimateSource): Draft {
  const t = totals(i)
  return validEntry({
    name: i.name, food_id: i.keep ? i.id : i.foodId, quantity: i.amount, kcal: t.kcal, kcal_low: t.low, kcal_high: t.high === null ? null : Math.min(KCAL_MAX, t.high), protein_g: t.protein, carbs_g: t.carbs, fat_g: t.fat,
    source: i.foodId ? 'saved' : source, photo_path: null,
  })
}
const toDish = ({ name, portion, one }: Item): Dish => validDish({ name, portion_label: portion, grams: one.grams !== null && one.grams >= 1 && one.grams <= 5000 ? one.grams : null, kcal: one.kcal, protein_g: one.protein, carbs_g: one.carbs, fat_g: one.fat })

/** Checks the whole list before anything is saved. A problem names the food it is about. */
export function toSave(items: Item[], source: EstimateSource, foods: Food[]): { drafts: Draft[]; dishes: { id: string; dish: Dish }[] } {
  const drafts: Draft[] = []
  const dishes: { id: string; dish: Dish }[] = []
  for (const [n, i] of items.entries()) {
    try {
      check(i)
      drafts.push(toDraft(i, source))
      if (!i.keep) continue
      const dish = toDish(i)
      if (nameTaken(foods, dish.name, i.id) || dishes.some((d) => d.dish.name.toLowerCase() === dish.name.toLowerCase())) throw new InputError('You already have a dish with this name. Change the name, or untick "Save as my dish".')
      dishes.push({ id: i.id, dish })
    } catch (e) {
      throw e instanceof InputError ? new InputError(`${i.name.trim() || `Food ${n + 1}`}: ${e.message}`) : e
    }
  }
  return { drafts, dishes }
}

export type MealIdea = AiOutput<'meals'>['ideas'][number]
const FOODS_MAX = 60
const MINE_MAX = 40
const BUILT_IN = BUILT_IN_FOODS.filter((f) => !NOT_A_MEAL.has(f.kind)).map(fromBuiltIn)
/** Newest dishes first, then the built in foods. Kept inside what the server accepts. */
export function mealsInput(foods: Food[], kcalLeft: number, proteinLeft: number | null, wish: string, goal: UserSettings['goal_mode'] = 'gain'): AiInput<'meals'> {
  const mine = [...foods].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, MINE_MAX).map(fromDish)
  const line = (s: Serving) => ({ name: s.name.slice(0, 100), portion: s.portion.slice(0, 60), kcal: Math.round(s.kcal), protein_g: round(s.protein, 1) })
  return {
    goal, kcal_left: kcalLeft, protein_left: Math.max(0, proteinLeft ?? 0), foods: [...mine, ...BUILT_IN.filter((s) => !nameTaken(foods, s.name))].slice(0, FOODS_MAX).map(line),
    wish: `${wish.trim().slice(0, WISH_MAX)}${proteinLeft === null ? ' (No protein target is set.)' : ''}`.trim(),
  }
}
/** An amount that is only a number needs a word after it. */
const counted = (amount: string) => (/^\s*\d+\s*$/.test(amount) ? `${amount.trim()} ${Number(amount) === 1 ? 'piece' : 'pieces'}` : amount)
export const ideaItems = (idea: MealIdea): Item[] => idea.items.map((i) => item(i.name, counted(i.amount), '', { grams: null, kcal: i.kcal, low: null, high: null, protein: i.protein_g, carbs: i.carbs_g ?? null, fat: i.fat_g ?? null }))
