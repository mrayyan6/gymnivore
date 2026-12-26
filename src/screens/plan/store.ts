import { db, inOneGo, save } from '@/lib/db'
import { changedRows, type PlanChange } from '@/rules/changes'

/** Saves all changes in one go. The returned undo puts the old rows back and takes out what was added. */
export async function applyToPlan(changes: PlanChange[]): Promise<() => Promise<unknown>> {
  const d = db()
  return inOneGo(d, [d.plan_items, d.pending], async () => {
    const before = await d.plan_items.toArray()
    const saved = await save('plan_items', changedRows(before, changes))
    const old = new Map(before.map((p) => [p.id, p]))
    return () => save('plan_items', saved.map((p) => old.get(p.id) ?? { ...p, deleted: true }))
  })
}
