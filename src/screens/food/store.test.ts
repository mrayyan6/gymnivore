import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { today } from '@/lib/dates'
import { closeAccount, db, useAccount } from '@/lib/db'
import { dishFrom, draftFrom, EMPTY_DISH, fromDish } from './logic'
import { addDish, addEntries, editDish, editEntry, setDeleted } from './store'

let n = 0
beforeEach(() => { closeAccount(); useAccount(`food${n++}`) })
const typed = dishFrom({ ...EMPTY_DISH, name: 'Omelette', kcal: '300', protein: '20' })

it('keeps old entries as they were when the dish changes', async () => {
  const dishId = await addDish(typed)
  const [id] = await addEntries('2026-12-20', [draftFrom(fromDish((await db().foods.get(dishId))!), 2)])
  await editDish(dishId, { ...typed, kcal: 999, protein_g: 1 })
  expect(await db().food_entries.get(id)).toMatchObject({ food_id: dishId, kcal: 600, protein_g: 40, quantity: 2, local_date: '2026-12-20', eaten_at: null })
  await setDeleted('foods', [dishId], true)
  expect(await db().food_entries.get(id)).toMatchObject({ kcal: 600, deleted: false })
})
it('deletes and brings back an entry unchanged', async () => {
  const [id] = await addEntries(today(), [draftFrom(fromDish((await db().foods.get(await addDish(typed)))!), 1)])
  const before = (await db().food_entries.get(id))!
  expect(before.eaten_at).not.toBeNull()
  await setDeleted('food_entries', [id], true)
  expect((await db().food_entries.get(id))!.deleted).toBe(true)
  await setDeleted('food_entries', [id], false)
  expect(await db().food_entries.get(id)).toEqual({ ...before, updated_at: expect.any(String) })
})
it('saves nothing when one entry is wrong', async () => {
  const good = { name: 'A', food_id: null, quantity: 1, kcal: 1, kcal_low: null, kcal_high: null, protein_g: 1, source: 'manual' as const, photo_path: null }
  await expect(addEntries(today(), [good, { ...good, quantity: 0 }])).rejects.toThrow('amount')
  expect(await db().food_entries.count()).toBe(0)
  const [id] = await addEntries(today(), [good])
  await expect(editEntry(id, { ...good, name: '' })).rejects.toThrow('name')
  expect((await db().food_entries.get(id))!.name).toBe('A')
})
