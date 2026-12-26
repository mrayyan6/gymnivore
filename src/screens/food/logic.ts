import type { BuiltInFood, FoodKind } from '@/data/foods'
import type { Food, FoodEntry, Row } from '@/data/types'
import { fromDate, toDate } from '@/lib/dates'

/** One portion of any food, from the saved dishes or the built in list. */
export interface Serving {
  key: string; name: string; portion: string; grams: number | null
  kcal: number; protein: number; fat: number | null; carbs: number | null
  /** Set only for saved dishes */
  foodId: string | null
  kind: FoodKind | 'mine'
  /** From a packet, so there is no oil to choose */
  packet?: boolean
  words: string
}
export type Oil = 'light' | 'normal' | 'heavy'
export const OILS: { id: Oil; label: string }[] = [{ id: 'light', label: 'Light' }, { id: 'normal', label: 'Normal' }, { id: 'heavy', label: 'Heavy' }]
export type QuickPortion = '0.5' | '1' | '1.5' | '2'
export const QUICK_PORTIONS: { id: QuickPortion; label: string }[] = [{ id: '0.5', label: 'Half' }, { id: '1', label: '1' }, { id: '1.5', label: '1.5' }, { id: '2', label: '2' }]
/** What every way of adding food produces. Numbers are totals for the quantity, so later edits to a dish never change it. */
export type Draft = Omit<FoodEntry, keyof Row | 'local_date' | 'eaten_at'>
export type Dish = Omit<Food, keyof Row>

/** A message the user can act on */
export class InputError extends Error {}

const OIL_KCAL = 120
export const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits
const round1 = (n: number) => round(n, 1)
export const whole = (n: number) => Math.round(n).toLocaleString('en-GB')

export const fromDish = (f: Food): Serving => ({ key: f.id, name: f.name, portion: f.portion_label, grams: f.grams, kcal: f.kcal, protein: f.protein_g, fat: f.fat_g, carbs: f.carbs_g, foodId: f.id, kind: 'mine', packet: Boolean(f.barcode), words: f.name.toLowerCase() })
export const fromBuiltIn = (f: BuiltInFood): Serving => {
  const part = f.grams / 100
  return { key: f.id, name: f.name, portion: f.portion, grams: f.grams, kcal: round1(f.kcal * part), protein: round1(f.protein * part), fat: round1(f.fat * part), carbs: round1(f.carbs * part), foodId: null, kind: f.kind, words: `${f.name} ${f.also}`.toLowerCase() }
}
export const hasOilChoice = (s: Serving) => !s.packet && (s.kind === 'dish' || s.kind === 'mine')

/** Every typed word must match the start of a word, so anda (egg) does not find chukandar (beetroot). Names that start with the text come first. */
export function search(servings: Serving[], text: string): Serving[] {
  const query = text.trim().toLowerCase()
  const words = query.split(/\s+/)
  const found = servings.filter((s) => words.every((w) => ` ${s.words}`.includes(` ${w}`)))
  return query ? [...found].sort((a, b) => Number(b.words.startsWith(query)) - Number(a.words.startsWith(query))) : found
}

/** null for an empty box, NaN for something that is not a number. Accepts 1.5, 1,5 and 1,200. */
export function parseNumber(text: string): number | null {
  const t = text.trim()
  if (!t) return null
  if (/^\d{1,3}(,\d{3})+$/.test(t)) return Number(t.replaceAll(',', ''))
  return /^(\d+[.,]?\d*|[.,]\d+)$/.test(t) ? Number(t.replace(',', '.')) : NaN
}

/** Light oil never takes away more than the dish's fat. When that is not known, it is what the protein leaves over. */
export function oilChange(s: Serving, oil: Oil): number {
  if (oil === 'normal' || !hasOilChoice(s)) return 0
  return oil === 'heavy' ? OIL_KCAL : -Math.min(OIL_KCAL, s.fat === null ? Math.max(0, s.kcal - s.protein * 4) : s.fat * 9, s.kcal)
}

export function draftFrom(s: Serving, quantity: number, oil: Oil = 'normal'): Draft {
  return {
    name: oil === 'normal' || !hasOilChoice(s) ? s.name : `${s.name} (${oil} oil)`, food_id: s.foodId, quantity,
    kcal: (s.kcal + oilChange(s, oil)) * quantity, kcal_low: null, kcal_high: null, protein_g: s.protein * quantity,
    carbs_g: s.carbs === null ? null : s.carbs * quantity, fat_g: s.fat === null ? null : (s.fat + oilChange(s, oil) / 9) * quantity, source: 'saved', photo_path: null,
  }
}

const inRange = (n: number, max: number, message: string) => { if (!(n >= 0 && n <= max)) throw new InputError(message); return round1(n) }
const orNull = <T>(n: number | null, f: (n: number) => T) => (n === null ? null : f(n))
const kcalOk = (n: number) => inRange(n, 10_000, 'Calories must be a number from 0 to 10,000.')
const carbsOk = (n: number) => inRange(n, 2000, 'Carbs must be a number from 0 to 2,000 g, or empty.')
const fatOk = (n: number) => inRange(n, 1000, 'Fat must be a number from 0 to 1,000 g, or empty.')
const proteinOk = (n: number) => inRange(n, 1000, 'Protein must be a number from 0 to 1,000 g.')
function nameOk(text: string, max: number) {
  const name = text.trim()
  if (!name) throw new InputError('Give it a name.')
  if (name.length > max) throw new InputError(`Use a shorter name, up to ${max} letters.`)
  return name
}

/** Same limits as the database, so a saved row can always sync. */
export function validEntry(d: Draft): Draft {
  if (!(d.quantity > 0 && d.quantity <= 100)) throw new InputError('The amount must be more than 0 and up to 100 portions.')
  return {
    ...d, name: nameOk(d.name, 200), quantity: Math.max(0.01, round(d.quantity, 2)),
    kcal: orNull(d.kcal, kcalOk), kcal_low: orNull(d.kcal_low, kcalOk), kcal_high: orNull(d.kcal_high, kcalOk), protein_g: orNull(d.protein_g, proteinOk),
    carbs_g: orNull(d.carbs_g ?? null, carbsOk), fat_g: orNull(d.fat_g ?? null, fatOk),
  }
}
export function validDish(d: Dish): Dish {
  const portion_label = d.portion_label.trim() || '1 portion'
  if (portion_label.length > 60) throw new InputError('Use a shorter portion name, up to 60 letters.')
  if (d.grams !== null && !(d.grams >= 1 && d.grams <= 5000)) throw new InputError('Grams must be a number from 1 to 5,000, or empty.')
  return { ...d, name: nameOk(d.name, 100), portion_label, grams: orNull(d.grams, round1), kcal: kcalOk(d.kcal), protein_g: proteinOk(d.protein_g), carbs_g: orNull(d.carbs_g, carbsOk), fat_g: orNull(d.fat_g, fatOk) }
}

export interface DishText { name: string; portion: string; grams: string; kcal: string; protein: string; carbs: string; fat: string }
export const EMPTY_DISH: DishText = { name: '', portion: '', grams: '', kcal: '', protein: '', carbs: '', fat: '' }
const needed = (text: string, message: string) => { const n = parseNumber(text); if (n === null) throw new InputError(message); return n }
/** Carbs and fat may stay empty. */
export const dishFrom = (t: DishText): Dish => validDish({
  name: t.name, portion_label: t.portion, grams: parseNumber(t.grams), kcal: needed(t.kcal, 'Enter the calories.'), protein_g: needed(t.protein, 'Enter the protein, or 0 if there is none.'),
  carbs_g: parseNumber(t.carbs), fat_g: parseNumber(t.fat),
})
export const manualDraft = (dish: Dish, foodId: string | null): Draft => ({ name: dish.name, food_id: foodId, quantity: 1, kcal: dish.kcal, kcal_low: null, kcal_high: null, protein_g: dish.protein_g, carbs_g: dish.carbs_g, fat_g: dish.fat_g, source: 'manual', photo_path: null })
export const nameTaken = (foods: Food[], name: string, exceptId?: string) => foods.some((f) => f.id !== exceptId && f.name.trim().toLowerCase() === name.trim().toLowerCase())

type Totals = Pick<Draft, 'kcal' | 'kcal_low' | 'kcal_high' | 'protein_g' | 'carbs_g' | 'fat_g'>
/** Scales what was saved in the entry. It never looks at the dish again. */
export function scaled(e: Totals & { quantity: number }, quantity: number): Totals {
  const by = (n: number | null) => orNull(n, (x) => round1((x * quantity) / e.quantity))
  return { kcal: by(e.kcal), kcal_low: by(e.kcal_low), kcal_high: by(e.kcal_high), protein_g: by(e.protein_g), carbs_g: by(e.carbs_g ?? null), fat_g: by(e.fat_g ?? null) }
}
export function editedEntry(e: FoodEntry, t: { name: string; quantity: string; kcal: string; protein: string; carbs: string; fat: string }): Draft {
  const quantity = needed(t.quantity, 'Enter how many portions.')
  const kcal = e.kcal === null ? parseNumber(t.kcal) : needed(t.kcal, 'Enter the calories.')
  const protein_g = e.protein_g === null ? parseNumber(t.protein) : needed(t.protein, 'Enter the protein, or 0 if there is none.')
  const auto = scaled(e, quantity)
  // An estimate range no longer applies once the calories are typed in by hand.
  const range = kcal === auto.kcal ? { kcal_low: auto.kcal_low, kcal_high: auto.kcal_high } : { kcal_low: null, kcal_high: null }
  return validEntry({ name: t.name, food_id: e.food_id, quantity, kcal, protein_g, carbs_g: parseNumber(t.carbs), fat_g: parseNumber(t.fat), ...range, source: e.source, photo_path: e.photo_path })
}

export function dayTotals(entries: FoodEntry[]) {
  const sum = (pick: (e: FoodEntry) => number | null | undefined) => entries.reduce((n, e) => n + (pick(e) ?? 0), 0)
  /** partly counts foods without carbs or fat. That is normal for older days, so it never becomes a warning. */
  return { kcal: sum((e) => e.kcal), protein: sum((e) => e.protein_g), carbs: sum((e) => e.carbs_g), fat: sum((e) => e.fat_g), partly: entries.filter((e) => e.carbs_g == null || e.fat_g == null).length, unknown: entries.filter((e) => e.kcal === null || e.protein_g === null).length }
}

const byTime = (a: FoodEntry, b: FoodEntry) => (a.eaten_at ?? '9').localeCompare(b.eaten_at ?? '9') || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
export const entriesOn = (entries: FoodEntry[], date: string) => entries.filter((e) => e.local_date === date).sort(byTime)

/** The newest entry of each food, newest first. */
export function recentFoods(entries: FoodEntry[], limit = 5): FoodEntry[] {
  const seen = new Set<string>()
  return entries.filter((e) => e.kcal !== null).sort((a, b) => b.local_date.localeCompare(a.local_date) || byTime(b, a))
    .filter((e) => { const name = e.name.toLowerCase(); if (seen.has(name)) return false; seen.add(name); return true }).slice(0, limit)
}
export const repeatDraft = (e: FoodEntry): Draft => ({ name: e.name, food_id: e.food_id, quantity: e.quantity, kcal: e.kcal, kcal_low: e.kcal_low, kcal_high: e.kcal_high, protein_g: e.protein_g, carbs_g: e.carbs_g ?? null, fat_g: e.fat_g ?? null, source: 'saved', photo_path: null })

/** The date in the address, or today when it is missing, broken or in the future. */
export const pickDate = (param: string | null, now: string) => (param && /^\d{4}-\d{2}-\d{2}$/.test(param) && toDate(fromDate(param)) === param && param <= now ? param : now)

/** Up to this much under or over the calorie target is fine. The same as KCAL_RANGE in the widget. */
export const KCAL_RANGE = 200
/** Red while there is too little, yellow around the target, black when it is too much. */
export const kcalColour = (eaten: number, target: number) => { const left = Math.round(target) - Math.round(eaten); return left > KCAL_RANGE ? 'var(--kcal-low)' : left < -KCAL_RANGE ? 'var(--kcal-over)' : 'var(--kcal-in)' }
