import { expect, it } from 'vitest'
import type { Activity, FoodEntry, SetRow, UserSettings, Workout } from '@/data/types'
import { buildWeek, type WeekInput } from './week'

const row = { user_id: 'u', updated_at: '', deleted: false }
const ate = (local_date: string, kcal: number | null, o: Partial<FoodEntry> = {}): FoodEntry => ({ ...row, id: `${local_date}${kcal}`, local_date, name: 'x', food_id: null, quantity: 1, kcal, kcal_low: null, kcal_high: null, protein_g: 50, carbs_g: 100, fat_g: 20, source: 'manual', photo_path: null, eaten_at: null, ...o })
const set = (local_date: string, status: SetRow['status'] = 'done') => ({ ...row, id: Math.random().toString(), workout_id: 'w', local_date, status }) as SetRow
const input = (o: Partial<WeekInput> = {}): WeekInput => ({ entries: [], activities: [], bodyLogs: [{ ...row, id: 'b', local_date: '2026-12-01', weight_kg: 70, waist_cm: null }], workouts: [], sets: [], settings: { kcal_target: 2500 } as UserSettings, ...o })
const MONDAY = '2026-12-28', TODAY = '2026-12-31'

it('averages only full days with food, so today and empty days do not pull it down', () => {
  const week = buildWeek(MONDAY, TODAY, input({ entries: [ate('2026-12-28', 2000), ate('2026-12-28', 400), ate('2026-12-30', 2600), ate(TODAY, 300), ate('2026-12-27', 9000)] }))
  expect(week.days.map((d) => d.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
  expect(week.days.map((d) => d.logged)).toEqual([true, false, true, true, false, false, false])
  expect(week.average).toEqual({ days: 2, kcal: 2500, protein: 75, carbs: 150, fat: 30 })
})
it('has no average without a full day, and leaves days with unknown carbs or fat out of theirs', () => {
  expect(buildWeek(MONDAY, TODAY, input({ entries: [ate(TODAY, 300), ate('2026-12-29', null)] })).average).toBeNull()
  expect(buildWeek(MONDAY, TODAY, input({ entries: [ate('2026-12-28', 2000, { carbs_g: undefined }), ate('2026-12-29', 2400)] })).average).toMatchObject({ days: 2, kcal: 2200, carbs: 100, fat: 20 })
  expect(buildWeek(MONDAY, TODAY, input({ entries: [ate('2026-12-28', 2000, { fat_g: null })] })).average).toMatchObject({ carbs: null, fat: null })
})
it('shows workouts and moving, and the higher target of that day', () => {
  const week = buildWeek(MONDAY, TODAY, input({
    sets: [set(MONDAY), set(MONDAY), set(MONDAY, 'skipped'), set('2026-12-29', 'skipped')], workouts: [{ ...row, id: 'w', local_date: MONDAY, plan_weekday: 1 } as Workout],
    activities: [{ ...row, id: 'a', local_date: '2026-12-30', kind: 'football', minutes: 90, km: null, steps: null, kcal: null, source: 'manual' } as Activity],
  }))
  expect(week.days[0]).toMatchObject({ workout: 'Upper body', sets: 2, target: 2500 })
  expect(week.days[1].workout).toBeNull()
  expect(week.days[2]).toMatchObject({ target: 3150, moves: [{ kind: 'football' }] })
  expect(week).toMatchObject({ workouts: 1, sets: 2 })
})
