import type { FoodEntry, UserSettings } from '@/data/types'
import { daysBetween } from '@/lib/dates'
import { updateSettings, useRows } from '@/lib/useData'
import { extraFor } from '@/rules/activity'
import { adjustTarget, type Adjustment } from '@/rules/nutrition'
import { Button, Card } from '@/ui/kit'
import { useSave } from './parts'

const WAIT = 14
/** null until the current target has had two full weeks. */
export function calorieCheck(date: string, settings: Pick<UserSettings, 'kcal_target' | 'kcal_target_set_on' | 'goal_mode'>, entries: Pick<FoodEntry, 'local_date' | 'kcal'>[], weights: { local_date: string; weight_kg: number | null }[], /** Food that was only for sport or a long walk */ extra: (date: string) => number = () => 0): Adjustment | null {
  const { kcal_target: target, kcal_target_set_on: since, goal_mode: mode } = settings
  if (target == null || (since && daysBetween(since, date) < WAIT)) return null
  const days = new Map<string, number>()
  for (const e of entries) if (e.kcal != null) days.set(e.local_date, (days.get(e.local_date) ?? 0) + e.kcal)
  return adjustTarget({ date, mode, target, weights: weights.map((w) => ({ date: w.local_date, kg: w.weight_kg })), eaten: [...days].map(([d, kcal]) => ({ date: d, kcal: kcal - extra(d) })) })
}

export function CalorieCheck({ date, settings, entries }: { date: string; settings: UserSettings; entries: FoodEntry[] }) {
  const weights = useRows('body_logs'), activities = useRows('activities')
  const { error, busy, run } = useSave()
  const result = weights && activities && calorieCheck(date, settings, entries, weights, (d) => extraFor(d, { activities, bodyLogs: weights }))
  if (!result || result.change === 0 || settings.kcal_target == null) return null
  const next = settings.kcal_target + result.change
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Two week check</h2>
      <p>{result.reason} New target: <span className="font-num text-xl font-semibold tabular-nums">{next}</span> kcal instead of {settings.kcal_target}.</p>
      {error && <p className="text-bad">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button look="main" disabled={busy} onClick={() => void run(async () => { await updateSettings({ kcal_target: next, kcal_target_set_on: date }) })}>Use {next}</Button>
        <Button disabled={busy} onClick={() => void run(async () => { await updateSettings({ kcal_target_set_on: date }) })}>Keep {settings.kcal_target}</Button>
      </div>
    </Card>
  )
}
