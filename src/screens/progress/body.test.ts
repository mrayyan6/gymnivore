import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays } from '@/lib/dates'
import { closeAccount, db, useAccount } from '@/lib/db'
import { bodyPoints, bodyTrend, readMeasure, saveBody, trendText, withAverage } from './body'

const TODAY = '2027-02-01'
/** One entry a day for `days` days up to today */
const daily = (days: number, weight: (ago: number) => number) => Array.from({ length: days }, (_, i) => ({ date: addDays(TODAY, i + 1 - days), value: weight(days - 1 - i) }))
let n = 0
beforeEach(() => { closeAccount(); useAccount(`body${n++}`) })

describe('saving', () => {
  it('keeps one row per date', async () => {
    await saveBody(TODAY, { weight_kg: 70.4, waist_cm: null }); await saveBody(TODAY, { weight_kg: 70.4, waist_cm: 80 }); await saveBody('2027-02-02', { weight_kg: 70.6, waist_cm: null })
    const rows = await db().body_logs.toArray()
    expect(rows).toHaveLength(2)
    expect(rows.find((r) => r.local_date === TODAY)).toMatchObject({ weight_kg: 70.4, waist_cm: 80 })
  })
  it('removes an emptied day and can fill it again', async () => {
    await saveBody(TODAY, { weight_kg: null, waist_cm: null })
    expect(await db().body_logs.count()).toBe(0)
    await saveBody(TODAY, { weight_kg: 70, waist_cm: null }); await saveBody(TODAY, { weight_kg: null, waist_cm: null })
    expect(bodyPoints(await db().body_logs.toArray(), 'weight_kg')).toEqual([])
    await saveBody(TODAY, { weight_kg: 71, waist_cm: null })
    expect(bodyPoints(await db().body_logs.toArray(), 'weight_kg')).toEqual([{ date: TODAY, value: 71 }])
    expect(await db().body_logs.count()).toBe(1)
  })
  it('reads typed numbers', () => {
    expect([readMeasure('70,4', 'weight_kg'), readMeasure(' ', 'weight_kg'), readMeasure('80.25', 'waist_cm')]).toEqual([70.4, null, 80.3])
    expect(readMeasure('704', 'weight_kg')).toBe('Body weight should be between 25 and 350 kg.')
    expect(readMeasure('abc', 'waist_cm')).toContain('between 30 and 250 cm')
  })
})

describe('averages', () => {
  it('uses the last 7 days, not the last 7 entries', () => {
    const points = [{ date: '2027-01-01', value: 50 }, { date: '2027-01-07', value: 60 }, { date: '2027-01-08', value: 62 }]
    expect(withAverage(points).map((p) => [p.raw, p.value])).toEqual([[50, 50], [60, 55], [62, 61]])
  })
  it('finds the weekly change', () => {
    expect(bodyTrend(daily(35, (ago) => 60 - (ago * 0.2) / 7), TODAY)).toEqual({ perWeek: 0.2, percent: 0.34, weeks: 4 })
    expect(bodyTrend(daily(14, (ago) => 60 + (ago * 0.7) / 7), TODAY)).toMatchObject({ perWeek: -0.7, weeks: 1 })
  })
  it('waits for enough entries', () => {
    expect(bodyTrend([], TODAY)).toEqual(null)
    expect(bodyTrend(daily(8, () => 60), TODAY)).toEqual(null)
    expect(bodyTrend(daily(30, () => 60).slice(0, 20), TODAY)).toEqual(null)
  })
  it('compares with the gain target in plain words', () => {
    const say = (perWeek: number, percent: number, goal: 'gain' | 'maintain' = 'gain') => trendText({ perWeek, percent, weeks: 4 }, 'weight_kg', goal)
    expect(say(0.2, 0.34)).toEqual({ tone: 'good', text: 'Up 0.2 kg a week over the last 4 weeks, about 0.34 percent. That is on the target of 0.25 to 0.5 percent a week.' })
    expect(say(0.05, 0.08).tone).toBe('warn')
    expect(say(0.5, 0.86).text).toContain('above the target')
    expect(say(-0.2, -0.34).text).toMatch(/^Down 0.2 kg a week/)
    expect(trendText(null, 'weight_kg', 'gain')).toEqual({ tone: 'soft', text: 'The weekly change shows up after two weeks in a row with at least 3 entries each.' })
    expect(say(0, 0, 'maintain')).toEqual({ tone: 'soft', text: 'Body weight is steady over the last 4 weeks.' })
    expect(trendText({ perWeek: 0.3, percent: 0.4, weeks: 1 }, 'waist_cm', 'gain').text).toBe('Up 0.3 cm a week since last week.')
  })
})
