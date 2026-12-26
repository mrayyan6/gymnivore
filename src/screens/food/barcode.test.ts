import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookUp, readCode, readProduct } from './barcode'
import { draftFrom } from './logic'
import { readLines } from './lines'

const CODE = '3017620422003'
/** Draws an EAN-13 the way it is printed, as grey pixels. */
function draw(code: string, wide = 3) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
  const R = L.map((s) => [...s].map((b) => (b === '1' ? '0' : '1')).join('')), G = R.map((s) => [...s].reverse().join(''))
  const sides = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][Number(code[0])]
  const bars = `101${[...code.slice(1, 7)].map((d, i) => (sides[i] === 'L' ? L : G)[Number(d)]).join('')}01010${[...code.slice(7)].map((d) => R[Number(d)]).join('')}101`
  const quiet = 12, width = (bars.length + quiet * 2) * wide, height = 120, data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (let y = 10; y < height - 10; y++) for (let x = 0; x < width; x++) if (bars[Math.floor(x / wide) - quiet] === '1') data.fill(20, (y * width + x) * 4, (y * width + x) * 4 + 3)
  return { data, width, height }
}

describe('barcodes', () => {
  it('takes only numbers with a right last digit', () => {
    expect(readCode(' 3017620 422003 ')).toBe(CODE)
    expect(readCode('96385074')).toBe('96385074')
    expect(readCode('036000291452')).toBe('0036000291452')
    for (const bad of ['3017620422004', '123', '', 'abc', '30176204220031']) expect(readCode(bad)).toBeNull()
  })
  it('reads the printed lines', () => {
    for (const code of [CODE, '5449000000996']) expect(readLines(draw(code))).toBe(code)
    expect(readLines({ data: new Uint8ClampedArray(200 * 100 * 4).fill(255), width: 200, height: 100 })).toBeNull()
  })
})

const spread = { product_name: 'Nutella', brands: 'Ferrero, Nutella', serving_quantity: '15', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } }
describe('products', () => {
  it('become one serving, without a choice of oil', () => {
    const { found } = readProduct(CODE, spread)
    expect(found).toMatchObject({ odd: false, serving: { name: 'Ferrero Nutella', portion: '1 serving', grams: 15, kcal: 80.9, protein: 0.9, carbs: 8.6, fat: 4.6 } })
    expect(draftFrom(found!.serving, 2, 'heavy')).toMatchObject({ name: 'Ferrero Nutella', kcal: 161.8, source: 'saved' })
  })
  it('use 100 g without a serving, and kJ without calories', () => {
    expect(readProduct(CODE, { ...spread, serving_quantity: 0, nutriments: { energy_100g: 2252, proteins_100g: 6.3 } }).found).toMatchObject({ serving: { portion: '100 g or ml', grams: 100, kcal: 538.2, carbs: null, fat: null } })
  })
  it('never treat a missing number as zero', () => {
    expect(readProduct(CODE, { ...spread, nutriments: { proteins_100g: 6 } })).toEqual({ name: 'Ferrero Nutella', found: null })
    expect(readProduct(CODE, { ...spread, nutriments: { 'energy-kcal_100g': 539, proteins_100g: '' } }).found).toBeNull()
    expect(readProduct(CODE, {})).toEqual({ name: '', found: null })
  })
  it('say so when the numbers cannot be right', () => {
    expect(readProduct(CODE, { ...spread, nutriments: { ...spread.nutriments, 'energy-kcal_100g': 2252 } }).found?.odd).toBe(true)
    expect(readProduct(CODE, { ...spread, nutriments: { ...spread.nutriments, 'energy-kcal_100g': 129 } }).found?.odd).toBe(true)
  })
})
describe('looking up', () => {
  afterEach(() => vi.unstubAllGlobals())
  const answer = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
  it('tells found, unknown and no answer apart', async () => {
    answer({ product: spread }); expect((await lookUp(CODE)).at).toBe('found')
    answer({ status: 0 }, 404); expect(await lookUp(CODE)).toEqual({ at: 'unknown', name: '' })
    answer({ product: { product_name: 'Example biscuit' } }); expect(await lookUp(CODE)).toEqual({ at: 'unknown', name: 'Example biscuit' })
    answer({}, 503); expect(await lookUp(CODE)).toEqual({ at: 'failed' })
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline') }); expect(await lookUp(CODE)).toEqual({ at: 'failed' })
  })
})
