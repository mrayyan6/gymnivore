import type { Exercise } from '@/data/exercises'
import { daysBetween } from '@/lib/dates'
import type { Session } from './target'

export type Verdict = { kind: 'improving' | 'flat' | 'dropping'; percent: number; sessions: number } | { kind: 'early'; sessions: number; needed: number }
export const NEEDED = 6

/** One strength number per session, only ever compared within the same exercise. */
export function strength(session: Session, kind: Exercise['kind']): number {
  return Math.max(...session.sets.map((s) => {
    const reps = s.reps ?? 0, w = s.weight_kg ?? 0
    if (kind === 'time') return reps
    if (kind === 'bodyweight') return (40 + w) * (1 + reps / 30)
    return reps === 1 ? w : w * (1 + reps / 30)
  }))
}

/** Sessions since the last break of more than 28 days, at most the latest 10. */
export function recentRun(sessions: Session[]): Session[] {
  let start = 0
  for (let i = 1; i < sessions.length; i++) if (daysBetween(sessions[i - 1].date, sessions[i].date) > 28) start = i
  return sessions.slice(start).slice(-10)
}

/** Median of all pairwise slopes, as percent change over 4 weeks. One odd day cannot flip it. */
export function verdict(sessions: Session[], kind: Exercise['kind']): Verdict {
  const run = recentRun(sessions)
  if (run.length < NEEDED) return { kind: 'early', sessions: run.length, needed: NEEDED }
  const points = run.map((s) => ({ date: s.date, y: strength(s, kind) }))
  const slopes: number[] = []
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) slopes.push((points[j].y - points[i].y) / Math.max(1, daysBetween(points[i].date, points[j].date)))
  slopes.sort((a, b) => a - b)
  const mid = slopes.length / 2
  const median = slopes.length % 2 ? slopes[Math.floor(mid)] : (slopes[mid - 1] + slopes[mid]) / 2
  const level = points.map((p) => p.y).sort((a, b) => a - b)[Math.floor(points.length / 2)] || 1
  const percent = (median * 28 * 100) / level
  const share = (sign: number) => slopes.filter((s) => Math.sign(s) === sign).length / slopes.length
  const kindOf = percent >= 2.5 && share(1) >= 0.6 ? 'improving' : percent <= -2.5 && share(-1) >= 0.6 ? 'dropping' : 'flat'
  return { kind: kindOf, percent: Math.round(percent * 10) / 10, sessions: run.length }
}
