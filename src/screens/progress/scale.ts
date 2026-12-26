import { daysBetween, formatDate } from '@/lib/dates'

/** Lowest and highest value to draw. A flat line still gets some room around it. */
export function yRange(values: number[], minSpan: number): [number, number] {
  const lo = Math.min(...values), hi = Math.max(...values)
  const room = Math.max(hi - lo, minSpan) * 1.2 - (hi - lo)
  return [Math.max(0, lo - room / 2), hi + room / 2]
}
/** About `count` round numbers inside the range. */
export function niceTicks([lo, hi]: [number, number], count = 4): number[] {
  const rough = (hi - lo) / count, power = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 5, 10].find((m) => m * power >= rough) ?? 10) * power
  const ticks: number[] = []
  for (let i = Math.ceil(lo / step); i * step <= hi; i++) ticks.push(Number((i * step).toFixed(6)))
  return ticks
}
/** Position of each date from 0 to 1, by calendar days. */
export function datePositions(dates: string[]): number[] {
  const total = daysBetween(dates[0], dates[dates.length - 1])
  return dates.map((d) => (total ? daysBetween(dates[0], d) / total : 0.5))
}
export const nearest = (positions: number[], at: number) => positions.reduce((best, p, i) => (Math.abs(p - at) < Math.abs(positions[best] - at) ? i : best), 0)
/** "9 Nov", or "9 Nov 2026" when it is not from the current year. */
export const shortDate = (date: string, now: string) => formatDate(date, { day: 'numeric', month: 'short', ...(date.slice(0, 4) === now.slice(0, 4) ? {} : { year: 'numeric' }) })
