import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { change, db, useAccount } from './db'

vi.stubGlobal('location', { search: '' }); vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} })
const { seed } = await import('./account')

it('sets up a new account once, even when called twice at the same time', async () => {
  useAccount('seed'); await Promise.all([seed('seed'), seed('seed'), seed('seed')])
  const plan = await db().plan_items.toArray()
  expect(plan).toHaveLength(24)
  expect(plan.reduce((n, p) => n + p.sets, 0)).toBe(72)
  expect(await db().equipment.count()).toBe(19)
  expect((await db().user_settings.get('seed'))!.training_days).toEqual([1, 2, 4, 5])
  // Only sent once somebody switches it.
  expect(await db().user_settings.get('seed')).not.toHaveProperty('food_only')
})
it('keeps both of two quick changes', async () => {
  await Promise.all([change('user_settings', 'seed', { height_cm: 180 }), change('user_settings', 'seed', { theme: 'dark' })])
  expect(await db().user_settings.get('seed')).toMatchObject({ height_cm: 180, theme: 'dark' })
})
