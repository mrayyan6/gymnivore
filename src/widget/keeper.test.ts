import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { closeAccount, db, save, useAccount } from '@/lib/db'
import type { UserSettings } from '@/data/types'
import { startKeeper } from './keeper'

const settings = {
  display_name: '', height_cm: null, birth_year: null, sex: null, goal_mode: 'gain', kcal_target: 2700, kcal_target_set_on: null, protein_target_g: null, priority_muscles: [],
  training_days: [1, 2, 4, 5], day_overrides: {}, comeback_start: null, start_weights: {}, weight_steps: {}, videos: {}, theme: 'system',
} satisfies Omit<UserSettings, 'id' | 'user_id' | 'updated_at' | 'deleted'>
const target = (kcal_target: number) => save('user_settings', { ...settings, kcal_target, id: 'me' })
const saved = async () => Object.values((await db().widget_snapshots.get('me'))?.days ?? {}).map((d) => (d as { kcal_left: number }).kcal_left)[0]
const real = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Waits for the result instead of a fixed time, because a busy computer can be slow. */
const becomes = (kcal: number) => vi.waitFor(async () => expect(await saved()).toBe(kcal), { timeout: 3000, interval: 10 })

let stop = () => {}
let clock = 0
beforeEach(() => { closeAccount(); clock = Date.now(); vi.spyOn(Date, 'now').mockImplementation(() => clock) })
afterEach(async () => { stop(); vi.restoreAllMocks(); await db().delete().catch(() => {}) })
const start = (maySave = () => true) => { const k = startKeeper(maySave); stop = k.stop; return k }

it('saves the first change at once and the next one only after 30 seconds', async () => {
  const timers = vi.spyOn(globalThis, 'setTimeout')
  useAccount('me'); await target(2700)
  start(); await becomes(2700)
  clock += 1000; await target(2500); await real(80); await target(2400); await real(80)
  expect(await saved()).toBe(2700)
  // The pause is one timer. Running it early stands in for waiting.
  const waits = timers.mock.calls.filter(([, ms]) => ms !== undefined && ms > 20_000)
  expect(waits.map(([, ms]) => ms)).toEqual([29_000])
  clock += 29_000; (waits[0][0] as () => void)(); await becomes(2400)
})
it('does not save the same summary again', async () => {
  useAccount('me'); await target(2700)
  const keeper = start(); await becomes(2700)
  const first = await db().widget_snapshots.get('me')
  clock += 60_000; await save('body_logs', { local_date: '2027-01-05', weight_kg: 70, waist_cm: null }); await target(2700); keeper.check(); await real(80)
  expect(await db().widget_snapshots.get('me')).toEqual(first)
})
it('waits while saving is not allowed, and for the first settings', async () => {
  useAccount('me')
  let ok = true
  const keeper = start(() => ok); await real(50)
  expect(await db().widget_snapshots.count()).toBe(0)
  ok = false; await target(2700); await real(50)
  expect(await db().widget_snapshots.count()).toBe(0)
  ok = true; keeper.check(); await becomes(2700)
})
it('stops for good when the account closes', async () => {
  useAccount('me'); await target(2700)
  const keeper = start(); keeper.stop(); await real(50)
  expect(await db().widget_snapshots.count()).toBe(0)
})
