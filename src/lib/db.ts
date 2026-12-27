import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie'
import { TABLES, type Row, type TableName, type Tables } from '@/data/types'

export interface Pending { key: string; table: TableName; id: string; at: number }
export interface Meta { key: string; value: unknown }

export type LocalDb = Dexie & { [K in TableName]: EntityTable<Tables[K], 'id'> } & { pending: Table<Pending, string>; meta: Table<Meta, string> }

/** One database per account, so two people on one device never mix. */
export function openDb(userId: string): LocalDb {
  const db = new Dexie(`gymnivore-${userId}`) as LocalDb
  const stores = Object.fromEntries(TABLES.filter((t) => t !== 'activities' && t !== 'my_exercises').map((t) => [t, 'id']))
  db.version(1).stores({
    ...stores, plan_items: 'id, weekday', focuses: 'id, month', workouts: 'id, local_date', sets: 'id, workout_id, local_date, exercise_id, [exercise_id+local_date]',
    food_entries: 'id, local_date', body_logs: 'id, local_date', pending: 'key, at', meta: 'key',
  })
  db.version(2).stores({ activities: 'id, local_date', my_exercises: 'id' })
  return db
}

let current: { db: LocalDb; userId: string } | null = null
let onWrite: () => void = () => {}
export const useAccount = (userId: string) => (current = current?.userId === userId ? current : { db: openDb(userId), userId }).db
export const closeAccount = () => { current?.db.close(); current = null }
export const db = () => { if (!current) throw new Error('No account is open'); return current.db }
export const userId = () => { if (!current) throw new Error('No account is open'); return current.userId }
export const setWriteListener = (fn: () => void) => { onWrite = fn }

/** The phone's storage did not answer. Nothing was saved. */
export class StuckError extends Error {}
const STUCK = 'This is not saved, because the storage of this phone did not answer. Try again. If it happens again, close Gymnivore fully and open it again.'
/** Sync gives up first, so a save that waits behind it can still go through. */
export const SAVE_LIMIT = 10_000, SYNC_LIMIT = 5_000

/** Waits for local work, but not forever. Android can pause the app in the middle of it, for example when the camera opens. */
export async function within<T>(work: PromiseLike<T>, limit: number, giveUp?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => { no(new StuckError(STUCK)); try { giveUp?.() } catch { /* It was over already. */ } }, limit) })
  try { return await Promise.race([work, late]) } finally { clearTimeout(timer) }
}
/** Every group of local writes goes through here. One that hangs is undone, so it cannot block all later ones. */
export function inOneGo<T>(d: Dexie, tables: Table[], job: () => PromiseLike<T>, limit = SAVE_LIMIT): Promise<T> {
  // Inside another group, the outer one keeps the time.
  if (Dexie.currentTransaction) return d.transaction('rw', tables, job)
  let mine: Transaction | undefined
  const work = d.transaction('rw', tables, (t) => { mine = t; return job() })
  return within(work, limit, () => mine?.abort())
}

type New<T extends Row> = Omit<T, keyof Row> & Partial<Pick<T, 'id' | 'deleted'>>

/** The only way to change data. Saves on the device first, then queues the row for sync. */
export async function save<K extends TableName>(table: K, rows: New<Tables[K]> | New<Tables[K]>[]): Promise<Tables[K][]> {
  const d = db(); const uid = userId(); const now = new Date().toISOString()
  const list = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ deleted: false, ...r, id: r.id ?? crypto.randomUUID(), user_id: uid, updated_at: now }) as unknown as Tables[K])
  await inOneGo(d, [d.table(table), d.pending], async () => {
    await d.table(table).bulkPut(list)
    await d.pending.bulkPut(list.map((r) => ({ key: `${table}:${r.id}`, table, id: r.id, at: Date.now() + Math.random() })))
  })
  onWrite()
  return list
}

export async function change<K extends TableName>(table: K, id: string, patch: Partial<Omit<Tables[K], keyof Row>> & { deleted?: boolean }) {
  const d = db()
  // One transaction, so two quick changes to the same row cannot undo each other.
  return inOneGo(d, [d.table(table), d.pending], async () => {
    const row = (await d.table(table).get(id)) as Tables[K] | undefined
    if (!row) throw new Error(`Missing ${table} row`)
    return (await save(table, { ...row, ...patch } as New<Tables[K]>))[0]
  })
}
export const remove = (table: TableName, id: string) => change(table, id, { deleted: true } as never)

/** Same input always gives the same id, so importing twice cannot create copies. */
export async function stableId(text: string) {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].slice(0, 16)
  h[6] = (h[6] & 0x0f) | 0x80; h[8] = (h[8] & 0x3f) | 0x80
  const s = h.map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
}
