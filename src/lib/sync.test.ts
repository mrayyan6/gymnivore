import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Row, TableName } from '@/data/types'
import { change, closeAccount, db, openDb, remove, save, stableId, useAccount } from './db'
import { syncOnce, type Remote } from './sync'

class FakeServer implements Remote {
  data = new Map<string, Row>(); tick = Date.parse('2026-12-24T00:00:00Z'); offline = false; calls: string[] = []; during?: () => Promise<unknown>
  async upsert(table: TableName, rows: Row[]) {
    if (this.offline) throw new Error('offline')
    this.calls.push(table)
    for (const r of rows) this.data.set(`${table}:${r.id}`, { ...r, updated_at: new Date((this.tick += 1000)).toISOString() })
    const hook = this.during; this.during = undefined; await hook?.()
  }
  async changedSince(table: TableName, since: string, offset: number, limit: number) {
    if (this.offline) throw new Error('offline')
    return [...this.data].filter(([k, r]) => k.startsWith(`${table}:`) && r.updated_at >= since).map(([, r]) => r)
      .sort((a, b) => a.updated_at.localeCompare(b.updated_at)).slice(offset, offset + limit)
  }
}
const food = (name: string, kcal = 100) => ({ name, kcal, portion_label: '1', grams: null, protein_g: 5, carbs_g: null, fat_g: null })
let server: FakeServer
let n = 0
beforeEach(() => { closeAccount(); useAccount(`t${n++}`); server = new FakeServer() })

describe('sync', () => {
  it('keeps changes made offline and sends them once', async () => {
    server.offline = true
    const [row] = await save('foods', food('Biryani'))
    await expect(syncOnce(db(), server)).rejects.toThrow('offline')
    expect(await db().pending.count()).toBe(1)
    server.offline = false
    await syncOnce(db(), server); await syncOnce(db(), server)
    expect(server.data.size).toBe(1)
    expect(server.calls).toEqual(['foods'])
    expect(await db().foods.get(row.id)).toMatchObject({ name: 'Biryani' })
  })
  it('sends a workout before its sets', async () => {
    const [w] = await save('workouts', { local_date: '2026-12-24', plan_weekday: 4, focus_id: null, source: 'app', note: '', finished_at: null })
    await save('sets', { workout_id: w.id, local_date: '2026-12-24', exercise_id: 'lat_pulldown', set_no: 1, planned_weight_kg: 40, planned_reps: 11, weight_kg: 40, reps: 11, rep_range: null, effort: null, status: 'done', placeholder: false, done_at: null })
    await syncOnce(db(), server)
    expect(server.calls).toEqual(['workouts', 'sets'])
  })
  it('does not lose an edit made while sending', async () => {
    const [row] = await save('foods', food('Old'))
    server.during = () => change('foods', row.id, { name: 'New' })
    await syncOnce(db(), server); await syncOnce(db(), server)
    expect(server.data.get(`foods:${row.id}`)).toMatchObject({ name: 'New' })
    expect(await db().foods.get(row.id)).toMatchObject({ name: 'New' })
  })
  it('brings changes and deletions to a second device', async () => {
    const [row] = await save('foods', food('Haleem'))
    await syncOnce(db(), server)
    const other = openDb(`other${n}`)
    await syncOnce(other, server)
    expect(await other.foods.get(row.id)).toMatchObject({ name: 'Haleem', deleted: false })
    await remove('foods', row.id); await syncOnce(db(), server); await syncOnce(other, server)
    expect(await other.foods.get(row.id)).toMatchObject({ deleted: true })
  })
  it('pulls more than one page', async () => {
    await save('foods', Array.from({ length: 1203 }, (_, i) => food(`f${i}`)))
    await syncOnce(db(), server)
    const other = openDb(`big${n}`); await syncOnce(other, server)
    expect(await other.foods.count()).toBe(1203)
  })
})
it('gives stable ids', async () => {
  expect(await stableId('a')).toBe(await stableId('a'))
  expect(await stableId('a')).not.toBe(await stableId('b'))
  expect(await stableId('a')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
