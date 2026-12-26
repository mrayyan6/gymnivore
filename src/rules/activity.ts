import type { Activity, ActivityKind, BodyLog, FoodEntry, UserSettings } from '@/data/types'
import { addDays } from '@/lib/dates'

/** MET says how hard something is, where 1 is rest and already counted. perKm is calories for each kg and km, on top of rest. */
export const ACTIVITIES: Record<ActivityKind, { label: string; met: number; perKm: number }> = {
  walk: { label: 'Walk', met: 3.3, perKm: 0.5 }, run: { label: 'Run', met: 8.5, perKm: 0.95 }, cycle: { label: 'Cycling', met: 6.8, perKm: 0.3 }, swim: { label: 'Swimming', met: 6, perKm: 4 },
  football: { label: 'Football', met: 7, perKm: 1.1 }, other: { label: 'Other sport', met: 5, perKm: 0 }, steps: { label: 'Steps', met: 1, perKm: 0.5 },
}
/** Steps of a normal day are already in the daily target. */
const NORMAL_STEPS = 7000, KM_PER_STEP = 0.00071
/** Watches often count too high, so they may only go this far above our own estimate. */
const WATCH_MAX = 1.25
const MAX_EXTRA = 1500, MAX_CARRY = 500
const FALLBACK_KG = 65
const round50 = (n: number) => Math.round(n / 50) * 50

/** Calories on top of a resting body. */
export function burned(a: Pick<Activity, 'kind' | 'minutes' | 'km' | 'steps' | 'kcal'>, kg: number): number {
  const { met, perKm } = ACTIVITIES[a.kind]
  if (a.kind === 'steps') return Math.max(0, (a.steps ?? 0) - NORMAL_STEPS) * KM_PER_STEP * perKm * kg
  const byTime = a.minutes ? ((met - 1) * kg * a.minutes) / 60 : 0, byWay = a.km ? perKm * kg * a.km : 0
  // Distance says more for a run or a walk. In football both count, because of the sprints and the standing around.
  const own = !byTime || !byWay ? byTime || byWay : a.kind === 'run' || a.kind === 'walk' ? byWay : (byTime + byWay) / 2
  if (!a.kcal) return own
  return own ? Math.min(a.kcal, own * WATCH_MAX) : a.kcal * 0.8
}

export function latestWeight(logs: Pick<BodyLog, 'local_date' | 'weight_kg'>[], date: string): number {
  return logs.filter((l) => l.weight_kg != null && l.local_date <= date).sort((a, b) => a.local_date.localeCompare(b.local_date)).at(-1)?.weight_kg ?? logs.find((l) => l.weight_kg != null)?.weight_kg ?? FALLBACK_KG
}

export interface MoveInput { activities: Activity[]; entries: Pick<FoodEntry, 'local_date' | 'kcal'>[]; bodyLogs: Pick<BodyLog, 'local_date' | 'weight_kg'>[]; settings: Pick<UserSettings, 'kcal_target'> }

/** Extra food for one day of moving more than usual. All sport counts in full, because the normal target only has lifting in it. Steps are mostly the same steps as the sport, so the larger one counts. */
export function extraFor(date: string, { activities, bodyLogs }: Pick<MoveInput, 'activities' | 'bodyLogs'>): number {
  const list = activities.filter((a) => !a.deleted && a.local_date === date)
  if (!list.length) return 0
  const kg = latestWeight(bodyLogs, date), of = (steps: boolean) => list.filter((a) => (a.kind === 'steps') === steps).map((a) => burned(a, kg))
  // A typed number of steps and the one from the phone are about the same day, so only the higher one counts.
  return Math.min(MAX_EXTRA, Math.max(0, round50(Math.max(of(false).reduce((n, kcal) => n + kcal, 0), ...of(true)))))
}

export interface DayTarget { base: number; /** For moving today */ extra: number; /** Yesterday's extra that was not eaten */ carry: number; total: number }
/** null without a calorie target. The target only ever goes up. */
export function dayTarget(date: string, input: MoveInput): DayTarget | null {
  const base = input.settings.kcal_target
  if (base === null) return null
  const extra = extraFor(date, input), before = addDays(date, -1), owed = extraFor(before, input)
  const eaten = input.entries.filter((e) => e.local_date === before && e.kcal !== null)
  // Without any food logged yesterday nobody knows what was missing.
  const missing = owed && eaten.length ? base + owed - eaten.reduce((n, e) => n + (e.kcal ?? 0), 0) : 0
  const carry = Math.max(0, round50(Math.min(owed, missing, MAX_CARRY)))
  return { base, extra, carry, total: base + extra + carry }
}

export const LIMITS = { minutes: 1440, km: 300, steps: 200_000, kcal: 10_000 }
/** "90 min, 7.2 km, 11,000 steps" */
export const activityText = (a: Pick<Activity, 'minutes' | 'km' | 'steps'>) =>
  [a.minutes && `${Math.round(a.minutes)} min`, a.km && `${Math.round(a.km * 100) / 100} km`, a.steps && `${a.steps.toLocaleString('en-GB')} steps`].filter(Boolean).join(', ')
