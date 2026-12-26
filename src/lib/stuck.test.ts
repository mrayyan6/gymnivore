import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addEntries } from '@/screens/food/store'
import { closeAccount, db, inOneGo, SAVE_LIMIT, StuckError, SYNC_LIMIT, useAccount } from './db'
import { syncOnce, type Remote } from './sync'

let n = 0
beforeEach(async () => { closeAccount(); await useAccount(`stuck${n++}`).open(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
afterEach(() => { vi.useRealTimers() })
const food = { name: 'Daal', food_id: null, quantity: 1, kcal: 200, kcal_low: null, kcal_high: null, protein_g: 9, source: 'photo' as const, photo_path: null }
const remote = (rows: () => unknown[] = () => []): Remote => ({ upsert: async () => {}, changedSince: async (table) => (table === 'foods' ? rows() : []) as never })
/** Holds the storage of one or more tables, like an app that was paused in the middle of a save. */
function hold() {
  let on = true
  const d = db().backendDB(), t = d.transaction(['pending', 'food_entries'], 'readwrite'), s = t.objectStore('pending')
  const again = () => { if (on) s.get('x').onsuccess = again }
  again()
  return async () => { on = false; await new Promise((ok) => { t.oncomplete = ok }) }
}

it('says so when a save hangs, and trying again adds the food once', async () => {
  const release = hold()
  const first = addEntries('2026-12-25', [food], ['a']).catch((e) => e)
  await vi.advanceTimersByTimeAsync(SAVE_LIMIT)
  expect(await first).toBeInstanceOf(StuckError)
  await release()
  await addEntries('2026-12-25', [food], ['a'])
  expect(await db().food_entries.count()).toBe(1)
  expect(await db().pending.count()).toBe(1)
})
it('undoes a group of writes that hangs, so the next save goes through', async () => {
  const d = db()
  let stop = false
  const stuck = inOneGo(d, [d.food_entries, d.pending], async () => { await d.pending.put({ key: 'half', table: 'foods', id: 'half', at: 1 }); while (!stop) await d.pending.get('x') }, SYNC_LIMIT).catch((e) => e)
  const saved = addEntries('2026-12-25', [food])
  await vi.advanceTimersByTimeAsync(SYNC_LIMIT)
  expect(await stuck).toBeInstanceOf(StuckError)
  stop = true
  await saved
  expect(await d.food_entries.count()).toBe(1)
  expect(await d.pending.get('half')).toBeUndefined()
})
it('ends a sync that hangs and starts a fresh one', async () => {
  const release = hold()
  const first = syncOnce(db(), remote()).catch((e) => e)
  await vi.advanceTimersByTimeAsync(SYNC_LIMIT)
  expect(await first).toBeInstanceOf(StuckError)
  await release()
  await syncOnce(db(), remote())
  expect((await db().meta.get('last_sync'))?.value).toBeTypeOf('number')
})
it('locks nothing when the server has nothing new', async () => {
  const lock = vi.spyOn(db(), 'transaction')
  await syncOnce(db(), remote())
  expect(lock).not.toHaveBeenCalled()
  await syncOnce(db(), remote(() => [{ id: 'f', user_id: 'u', updated_at: '2026-12-25T10:00:00Z', deleted: false, name: 'Roti' }]))
  expect(lock).toHaveBeenCalledOnce()
  expect(await db().foods.count()).toBe(1)
})
