import { round, type Serving } from './logic'

/** Checks the last digit, so a number that was read or typed wrong is never looked up. 12 digits become 13, as most databases store them. */
export function readCode(text: string): string | null {
  const code = text.replace(/\s/g, '')
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return null
  const sum = [...code.slice(0, -1)].reverse().reduce((n, d, i) => n + Number(d) * (i % 2 ? 1 : 3), 0)
  if ((10 - (sum % 10)) % 10 !== Number(code.at(-1))) return null
  return code.length === 12 ? `0${code}` : code
}

/** For a packet without a serving size. Then the grams have to be typed. */
export const PER_100 = '100 g or ml'
export interface Product { serving: Serving; /** The numbers do not fit together, so somebody typed them in wrong */ odd: boolean }
type Json = Record<string, unknown>
const num = (v: unknown) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null }
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** The name and values of a product. The values are missing when the database does not have them, because empty never means zero. */
export function readProduct(code: string, product: Json): { name: string; found: Product | null } {
  const brand = text(product.brands).split(',')[0].trim(), title = text(product.product_name_en) || text(product.product_name)
  const name = (title.toLowerCase().includes(brand.toLowerCase()) ? title : `${brand} ${title}`).trim().slice(0, 100)
  const n = (product.nutriments ?? {}) as Json
  const kj = num(n.energy_100g), kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : kj / 4.184)
  const protein = num(n.proteins_100g), carbs = num(n.carbohydrates_100g), fat = num(n.fat_100g)
  if (!name || kcal === null || protein === null) return { name, found: null }
  const size = num(product.serving_quantity), grams = size !== null && size >= 1 && size <= 2000 ? size : 100, part = grams / 100
  const sum = carbs === null || fat === null ? kcal : protein * 4 + carbs * 4 + fat * 9
  return {
    name,
    found: {
      odd: kcal > 900 || protein + (carbs ?? 0) + (fat ?? 0) > 105 || Math.abs(sum - kcal) > Math.max(40, kcal * 0.3),
      serving: {
        key: code, name, portion: grams === size ? '1 serving' : PER_100, grams, kcal: round(kcal * part, 1), protein: round(protein * part, 1),
        carbs: carbs === null ? null : round(carbs * part, 1), fat: fat === null ? null : round(fat * part, 1), foodId: null, kind: 'snack', packet: true, words: name.toLowerCase(),
      },
    },
  }
}

export type Lookup = { at: 'found'; product: Product } | { at: 'unknown'; name: string } | { at: 'failed' }
const FIELDS = 'product_name,product_name_en,brands,serving_quantity,nutriments'
/** Open Food Facts is free and filled in by volunteers. It only gets the number on the packet. */
export async function lookUp(code: string): Promise<Lookup> {
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12_000) })
    if (res.status !== 404 && !res.ok) return { at: 'failed' }
    const { product } = (await res.json()) as { product?: Json }
    if (!product) return { at: 'unknown', name: '' }
    const { name, found } = readProduct(code, product)
    return found ? { at: 'found', product: found } : { at: 'unknown', name }
  } catch { return { at: 'failed' } }
}
