import type { TableName } from '@/data/types'
import { today } from '@/lib/dates'
import { change, save } from '@/lib/db'
import { validDish, validEntry, type Dish, type Draft } from './logic'

/** Checks every entry first, then saves them together. The time is only known for today. With ids, trying again never makes a second copy. */
export async function addEntries(date: string, drafts: Draft[], ids?: string[]): Promise<string[]> {
  const eaten_at = date === today() ? new Date().toISOString() : null
  const rows = await save('food_entries', drafts.map((d, n) => ({ ...validEntry(d), local_date: date, eaten_at, ...(ids && { id: ids[n] }) })))
  return rows.map((r) => r.id)
}
export const editEntry = async (id: string, draft: Draft) => change('food_entries', id, validEntry(draft))
export const addDish = async (dish: Dish) => (await save('foods', validDish(dish)))[0].id
/** The ids are chosen by the caller, so trying again after a failure never makes a second copy. */
export const addDishes = async (list: { id: string; dish: Dish }[]) => { if (list.length) await save('foods', list.map(({ id, dish }) => ({ ...validDish(dish), id }))) }
export const editDish = async (id: string, dish: Dish) => change('foods', id, validDish(dish))
export async function setDeleted(table: Extract<TableName, 'foods' | 'food_entries'>, ids: string[], deleted: boolean) {
  for (const id of ids) await change(table, id, { deleted })
}
