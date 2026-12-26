import { liveQuery } from 'dexie'
import type { Row } from '@/data/types'
import { today } from '@/lib/dates'
import { db, save, userId } from '@/lib/db'
import { buildSnapshot, sameContent, type WidgetInput } from './snapshot'

export const SAVE_EVERY = 30_000
const live = <T extends Row>(rows: T[]) => rows.filter((r) => !r.deleted)

/** null until the account has its own settings. Defaults must never replace a good summary. */
async function readInput(): Promise<WidgetInput | null> {
  const d = db()
  const [settings, planItems, focuses, workouts, sets, entries, activities, bodyLogs] = await Promise.all([
    d.user_settings.get(userId()), d.plan_items.toArray(), d.focuses.toArray(), d.workouts.toArray(), d.sets.toArray(), d.food_entries.toArray(), d.activities.toArray(), d.body_logs.toArray(),
  ])
  return settings ? { settings, planItems: live(planItems), focuses: live(focuses), workouts: live(workouts), sets: live(sets), entries: live(entries), activities: live(activities), bodyLogs: live(bodyLogs) } : null
}

export interface Keeper { check: () => void; stop: () => void }

/** Watches the data and stores a new summary when it changed. The first change is saved at once, later ones after the pause. */
export function startKeeper(maySave: () => boolean): Keeper {
  const owner = userId()
  let input: WidgetInput | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false, busy = false, again = false, lastSaved = 0, day = today()

  const check = () => {
    if (stopped || timer !== undefined) return
    timer = setTimeout(() => { timer = undefined; void store() }, Math.max(0, lastSaved + SAVE_EVERY - Date.now()))
  }
  const store = async () => {
    if (busy) { again = true; return }
    if (stopped || !input || !maySave()) return
    busy = true
    try {
      const days = buildSnapshot(input, today())
      const old = await db().widget_snapshots.get(owner)
      if (stopped || userId() !== owner || (old && !old.deleted && sameContent(old.days, days))) return
      lastSaved = Date.now()
      await save('widget_snapshots', { id: owner, days: { ...days } })
    } catch { /* The next change tries again. The widget keeps its last summary until then. */ }
    finally { busy = false; if (again) { again = false; check() } }
  }

  const watch = liveQuery(readInput).subscribe({ next: (value) => { input = value; check() }, error: () => {} })
  const clock = setInterval(() => { if (day !== today()) { day = today(); check() } }, 60_000)
  return { check, stop: () => { stopped = true; clearTimeout(timer); clearInterval(clock); watch.unsubscribe() } }
}
