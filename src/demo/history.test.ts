import { describe, expect, it } from 'vitest'
import { BASE_PLAN } from '@/data/basePlan'
import type { SetRow, UserSettings } from '@/data/types'
import { addDays } from '@/lib/dates'
import { buildLifts, countVerdicts } from '@/screens/progress/data'
import { buildHistory } from './history'

const week = Array.from({ length: 7 }, (_, i) => addDays('2026-12-21', i))
describe('demo history', () => {
  it.each(week)('has a workout that is started but not finished on %s', (today) => {
    const { workouts, sets, settings } = buildHistory(today, (key) => key), now = workouts.filter((w) => w.local_date === today)
    expect(now).toHaveLength(1)
    expect(now[0].finished_at).toBeNull()
    const planned = BASE_PLAN.filter((p) => p.weekday === now[0].plan_weekday).reduce((n, p) => n + p.sets, 0), done = sets.filter((s) => s.local_date === today).length
    expect(done).toBeGreaterThan(3)
    expect(done).toBeLessThan(planned)
    expect(settings.day_overrides?.[today] ?? now[0].plan_weekday).toBe(now[0].plan_weekday)
  })
  it.each(week)('never writes the same row twice and nothing after %s', (today) => {
    const h = buildHistory(today, (key) => key)
    for (const list of [h.workouts, h.sets, h.entries, h.bodyLogs, h.activities]) {
      expect(new Set(list.map((r) => r.id)).size).toBe(list.length)
      expect(list.every((r) => r.local_date <= today)).toBe(true)
    }
  })
  it('gives the same history after a reload', () => expect(buildHistory(week[0], (k) => k)).toEqual(buildHistory(week[0], (k) => k)))
  it('shows mostly lifts that improve, but not only', () => {
    const { sets, settings } = buildHistory(week[6], (key) => key)
    const { all } = buildLifts(sets as SetRow[], (settings as UserSettings).priority_muscles)
    const { improving } = countVerdicts(all)
    expect(improving).toBeGreaterThan(all.length / 2)
    expect(improving).toBeLessThan(all.length)
  })
})
