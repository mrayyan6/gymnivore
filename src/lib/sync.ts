import { inOneGo, SYNC_LIMIT, within, type LocalDb } from './db'
import { TABLES, type Row, type TableName } from '@/data/types'

/** The two calls sync needs. Supabase in the app, a fake in tests. */
export interface Remote {
  upsert(table: TableName, rows: Row[]): Promise<void>
  /** Rows changed at or after `since`, oldest first */
  changedSince(table: TableName, since: string, offset: number, limit: number): Promise<Row[]>
}

const PUSH = 200, PULL = 500
const EPOCH = '1970-01-01T00:00:00Z'
/** Look back a little, in case another device was saving at the same moment. */
const overlap = (iso: string) => (iso === EPOCH ? iso : new Date(Date.parse(iso) - 10_000).toISOString())

/** The server calls have their own time limit. This one is for the phone's storage, so a sync that hangs ends and the next one starts fresh. */
const local = <T>(work: PromiseLike<T>) => within(work, SYNC_LIMIT)

async function push(db: LocalDb, remote: Remote) {
  for (const table of TABLES) {
    for (;;) {
      const batch = (await local(db.pending.where('key').startsWith(`${table}:`).toArray())).slice(0, PUSH)
      if (!batch.length) break
      const rows = (await local(db.table(table).bulkGet(batch.map((p) => p.id)))).filter(Boolean) as Row[]
      if (rows.length) await remote.upsert(table, rows)
      await inOneGo(db, [db.pending], async () => {
        // Keep an entry if the row was edited again while it was being sent.
        for (const p of batch) { const cur = await db.pending.get(p.key); if (cur?.at === p.at) await db.pending.delete(p.key) }
      }, SYNC_LIMIT)
    }
  }
}

/** All tables at the same time, because the server can be far away and each question takes time. Waits for all of them, also when one fails. */
async function pull(db: LocalDb, remote: Remote) {
  const results = await Promise.allSettled(TABLES.map(async (table) => {
    const key = `cursor:${table}`
    const cursor = ((await local(db.meta.get(key)))?.value as string) ?? EPOCH
    let newest = cursor
    for (let offset = 0; ; offset += PULL) {
      const rows = await remote.changedSince(table, overlap(cursor), offset, PULL)
      // Most of the time there is nothing new, and then nothing has to be locked.
      if (rows.length) await inOneGo(db, [db.table(table), db.pending], async () => {
        for (const row of rows) {
          // A local change that has not been sent yet wins over the server copy.
          if (await db.pending.get(`${table}:${row.id}`)) continue
          await db.table(table).put(row)
        }
      }, SYNC_LIMIT)
      if (rows.length) newest = rows[rows.length - 1].updated_at
      if (rows.length < PULL) break
    }
    if (newest !== cursor) await local(db.meta.put({ key, value: newest }))
  }))
  for (const r of results) if (r.status === 'rejected') throw r.reason
}

const running = new WeakMap<LocalDb, Promise<void>>()
/** Push, then pull. Calls that overlap share one run. */
export function syncOnce(db: LocalDb, remote: Remote): Promise<void> {
  const existing = running.get(db)
  if (existing) return existing
  const run = (async () => { await push(db, remote); await pull(db, remote); await local(db.meta.put({ key: 'last_sync', value: Date.now() })) })()
    .finally(() => running.delete(db))
  running.set(db, run)
  return run
}
