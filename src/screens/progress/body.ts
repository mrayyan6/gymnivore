import type { BodyLog, UserSettings } from '@/data/types'
import { addDays, daysBetween } from '@/lib/dates'
import { change, db, remove, save, stableId, userId } from '@/lib/db'
import { round, type Point } from './data'

export type Measure = 'weight_kg' | 'waist_cm'
/** The same limits as the database */
export const LIMITS: Record<Measure, { min: number; max: number; digits: number; unit: string; label: string }> = {
  weight_kg: { min: 25, max: 350, digits: 2, unit: 'kg', label: 'Body weight' }, waist_cm: { min: 30, max: 250, digits: 1, unit: 'cm', label: 'Waist' },
}
export const GAIN_TARGET = { low: 0.25, high: 0.5 }
const WINDOW = 7, ENOUGH = 3, LOOK_BACK = 4

/** Reads a typed number. An empty box is null, a bad one is a sentence to show. */
export function readMeasure(text: string, measure: Measure): number | null | string {
  const { min, max, digits, unit, label } = LIMITS[measure], t = text.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return n >= min && n <= max ? round(n, digits) : `${label} should be between ${min} and ${max} ${unit}.`
}

/** One row per date: changes the row of that day when there is one. */
export async function saveBody(date: string, values: Pick<BodyLog, Measure>) {
  const old = (await db().body_logs.where('local_date').equals(date).toArray()).find((r) => !r.deleted)
  const empty = values.weight_kg == null && values.waist_cm == null
  if (old) return empty ? remove('body_logs', old.id) : change('body_logs', old.id, values)
  if (!empty) await save('body_logs', { id: await stableId(`body:${userId()}:${date}`), local_date: date, ...values })
}

export function bodyPoints(logs: BodyLog[], measure: Measure): Point[] {
  const days = new Map<string, number>()
  for (const l of logs) { const value = l[measure]; if (!l.deleted && value != null) days.set(l.local_date, value) }
  return [...days].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date))
}

function average(points: Point[], date: string) {
  const near = points.filter((p) => { const age = daysBetween(p.date, date); return age >= 0 && age < WINDOW })
  return { count: near.length, value: near.reduce((sum, p) => sum + p.value, 0) / near.length }
}
export interface BodyPoint extends Point { raw: number }
/** The average of the 7 days up to each entry, with the entry itself beside it. */
export const withAverage = (points: Point[]): BodyPoint[] => points.map((p) => ({ date: p.date, raw: p.value, value: round(average(points, p.date).value, 2) }))

export interface Trend { perWeek: number; percent: number; weeks: number }
/** Compares the last 7 days with the 7 days up to 4 weeks earlier. A longer look back hides daily ups and downs. null means too few entries. */
export function bodyTrend(points: Point[], date: string): Trend | null {
  const now = average(points, date)
  if (now.count < ENOUGH) return null
  for (let weeks = LOOK_BACK; weeks > 0; weeks--) {
    const then = average(points, addDays(date, -7 * weeks))
    if (then.count < ENOUGH) continue
    const perWeek = (now.value - then.value) / weeks
    return { perWeek: round(perWeek, 2), percent: round((perWeek * 100) / then.value, 2), weeks }
  }
  return null
}

export function trendText(t: Trend | null, measure: Measure, goal: UserSettings['goal_mode']): { text: string; tone: 'soft' | 'good' | 'warn' } {
  const { unit, label } = LIMITS[measure]
  if (!t) return { tone: 'soft', text: `The weekly change shows up after two weeks in a row with at least ${ENOUGH} entries each.` }
  const size = `${Math.abs(t.perWeek)} ${unit} a week`, span = t.weeks === 1 ? 'since last week' : `over the last ${t.weeks} weeks`
  const moved = t.perWeek === 0 ? `${label} is steady ${span}.` : `${t.perWeek > 0 ? 'Up' : 'Down'} ${size} ${span}${measure === 'weight_kg' ? `, about ${Math.abs(t.percent)} percent` : ''}.`
  if (measure !== 'weight_kg' || goal !== 'gain') return { tone: 'soft', text: moved }
  const target = `the target of ${GAIN_TARGET.low} to ${GAIN_TARGET.high} percent a week`
  if (t.percent < GAIN_TARGET.low) return { tone: 'warn', text: `${moved} That is below ${target}.` }
  if (t.percent > GAIN_TARGET.high) return { tone: 'warn', text: `${moved} That is above ${target}.` }
  return { tone: 'good', text: `${moved} That is on ${target}.` }
}
