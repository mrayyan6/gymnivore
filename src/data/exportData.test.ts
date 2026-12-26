import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeAccount, remove, save, useAccount } from '@/lib/db'
import { deliver, exportJson, exportSetsCsv } from './exportData'

let n = 0
beforeEach(() => { closeAccount(); useAccount(`exp${n++}`) })
afterEach(() => vi.unstubAllGlobals())
const set = { workout_id: 'w', local_date: '2026-01-05', exercise_id: 'lat_pulldown', set_no: 1, planned_weight_kg: 40, planned_reps: 11, weight_kg: 35, reps: 10, rep_range: '8-12', effort: 1 as const, status: 'changed' as const, placeholder: false, done_at: null }

describe('export', () => {
  it('has every row except deleted ones and widget tokens', async () => {
    await save('sets', set)
    const [gone] = await save('foods', { name: 'Old dish', portion_label: '1', grams: null, kcal: 1, protein_g: 0, carbs_g: null, fat_g: null })
    await remove('foods', gone.id)
    await save('widget_tokens', { label: 'Phone', token_hash: 'secret-hash' })
    const text = await exportJson()
    expect(text).not.toMatch(/secret-hash|widget_tokens|token_hash|Old dish/)
    expect(JSON.parse(text).data.sets).toHaveLength(1)
  })
  it('writes sets as CSV, oldest first', async () => {
    await save('sets', [set, { ...set, set_no: 2, exercise_id: 'plank', weight_kg: null, planned_weight_kg: null, planned_reps: 60, reps: 45, effort: null, local_date: '2026-01-04' }])
    const [head, first, second] = (await exportSetsCsv()).split('\r\n')
    expect(head.split(',')).toHaveLength(13)
    expect(first).toBe('2026-01-04,Plank,Abs,2,,none,,45,,60,changed,,no')
    expect(second).toBe('2026-01-05,Lat pulldown,Back,1,35,total,10,,40,11,changed,1 to 2 more,no')
  })
})

describe('handing over the file', () => {
  const page = (share: () => Promise<void>, canShare = true) => {
    const click = vi.fn()
    vi.stubGlobal('navigator', { canShare: () => canShare, share })
    vi.stubGlobal('document', { createElement: () => ({ click, remove: () => {} }), body: { append: () => {} } })
    return click
  }
  const fail = (name: string) => () => Promise.reject(new DOMException('no', name))
  it.each([
    ['shared', async () => {}, true, 0], ['cancelled', fail('AbortError'), true, 0], ['downloaded', fail('NotAllowedError'), true, 1], ['downloaded', async () => {}, false, 1],
  ])('%s', async (result, share, can, clicks) => {
    const click = page(share, can)
    expect(await deliver('a.csv', 'text/csv', 'x')).toBe(result)
    expect(click).toHaveBeenCalledTimes(clicks)
  })
})
