import { seed } from '@/lib/account'
import { today } from '@/lib/dates'
import { change, db, inOneGo, save, stableId, userId } from '@/lib/db'
import { buildHistory } from './history'

const FILLED = 'demo_filled_on'

/** Fills the demo once a day. A new day starts again, so the history never ends weeks ago. */
export async function fillDemo() {
  const d = db(), now = today()
  if ((await d.meta.get(FILLED))?.value === now) return
  await inOneGo(d, d.tables, async () => { for (const table of d.tables) await table.clear() })
  await seed(userId())
  const keys: string[] = []
  buildHistory(now, (key) => { keys.push(key); return key })
  const ids = new Map(await Promise.all(keys.map(async (key) => [key, await stableId(`demo:${key}`)] as const)))
  const made = buildHistory(now, (key) => ids.get(key)!)
  await inOneGo(d, d.tables, async () => {
    await change('user_settings', userId(), made.settings)
    await save('workouts', made.workouts)
    await save('sets', made.sets)
    await save('food_entries', made.entries)
    await save('body_logs', made.bodyLogs)
    await save('activities', made.activities)
    // Nothing is ever sent from the demo.
    await d.pending.clear()
    await d.meta.put({ key: FILLED, value: now })
  })
}
