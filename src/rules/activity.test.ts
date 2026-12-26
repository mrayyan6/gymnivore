import { describe, expect, it } from 'vitest'
import type { Activity } from '@/data/types'
import { burned, dayTarget, extraFor, type MoveInput } from './activity'

const act = (o: Partial<Activity>): Activity => ({ id: 'a', user_id: 'u', updated_at: '', deleted: false, local_date: '2026-12-31', kind: 'football', minutes: null, km: null, steps: null, kcal: null, source: 'manual', ...o })
const day = (o: Partial<MoveInput> = {}): MoveInput => ({ activities: [act({ minutes: 90 })], entries: [], bodyLogs: [{ local_date: '2026-12-20', weight_kg: 70 }], settings: { kcal_target: 2500 }, ...o })

describe('calories for moving', () => {
  it('estimates from time, distance or both', () => {
    expect(burned(act({ minutes: 90 }), 70)).toBe(630)
    expect(burned(act({ minutes: 90, km: 8 }), 70)).toBeCloseTo((630 + 616) / 2)
    expect(burned(act({ kind: 'run', km: 10, minutes: 90 }), 70)).toBeCloseTo(665)
    expect(burned(act({ kind: 'steps', steps: 6000 }), 70)).toBe(0)
    expect(burned(act({ kind: 'steps', steps: 17000 }), 70)).toBeCloseTo(248.5)
  })
  it('trusts a watch, but not far above the estimate', () => {
    expect(burned(act({ minutes: 90, kcal: 480 }), 70)).toBe(480)
    expect(burned(act({ minutes: 90, kcal: 1200 }), 70)).toBe(787.5)
    expect(burned(act({ kcal: 500 }), 70)).toBe(400)
  })
  it('counts all sport of that day in full', () => {
    expect(extraFor('2026-12-31', day())).toBe(650)
    // 630 for the football and 80.5 for the walk
    expect(extraFor('2026-12-31', day({ activities: [act({ minutes: 90 }), act({ id: 'b', kind: 'walk', minutes: 30 })] }))).toBe(700)
    expect(extraFor('2026-12-30', day())).toBe(0)
    expect(extraFor('2026-12-31', day({ activities: [act({ minutes: 90, deleted: true })] }))).toBe(0)
  })
  it('counts the same steps once', () => {
    const typed = act({ id: 'c', kind: 'steps', steps: 15000 }), sent = act({ id: 'd', kind: 'steps', steps: 15500, source: 'health' })
    expect(extraFor('2026-12-31', day({ activities: [sent] }))).toBe(200)
    expect(extraFor('2026-12-31', day({ activities: [typed, sent] }))).toBe(200)
    expect(extraFor('2026-12-31', day({ activities: [act({ minutes: 90 }), act({ id: 'b', kind: 'steps', steps: 17000 })] }))).toBe(650)
  })
})

describe('target of a day', () => {
  const ate = (kcal: number) => [{ local_date: '2026-12-31', kcal }]
  it('goes up on the day itself', () => expect(dayTarget('2026-12-31', day())).toEqual({ base: 2500, extra: 650, carry: 0, total: 3150 }))
  it('adds what was missing on the next day, at most what was earned', () => {
    expect(dayTarget('2027-01-01', day({ entries: ate(2900) }))).toEqual({ base: 2500, extra: 0, carry: 250, total: 2750 })
    expect(dayTarget('2027-01-01', day({ entries: ate(1500), activities: [act({ minutes: 45 })] }))).toMatchObject({ carry: 300 })
    expect(dayTarget('2027-01-01', day({ entries: ate(1500), activities: [act({ minutes: 240 })] }))).toMatchObject({ carry: 500 })
  })
  it('never goes down, and stays normal without food logged', () => {
    expect(dayTarget('2027-01-01', day({ entries: ate(3600) }))).toMatchObject({ carry: 0, total: 2500 })
    expect(dayTarget('2027-01-01', day())).toMatchObject({ total: 2500 })
    expect(dayTarget('2027-01-02', day({ entries: ate(2000) }))).toMatchObject({ total: 2500 })
    expect(dayTarget('2026-12-31', day({ settings: { kcal_target: null } }))).toBeNull()
  })
})
