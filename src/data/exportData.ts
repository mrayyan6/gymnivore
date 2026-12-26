import { exercise, muscleLabel } from './exercises'
import { TABLES, type Row, type SetRow, type TableName } from './types'
import { today } from '@/lib/dates'
import { db } from '@/lib/db'

/** Widget tokens open a door into the account, so they never leave the app. */
const EXPORTED = TABLES.filter((t) => t !== 'widget_tokens')
const EFFORT = ['No', '1 to 2 more', '3 or more']

export async function exportJson(): Promise<string> {
  const data: Partial<Record<TableName, Row[]>> = {}
  for (const t of EXPORTED) data[t] = ((await db().table(t).toArray()) as Row[]).filter((r) => !r.deleted)
  return JSON.stringify({ app: 'Gym Coach', version: 1, exported_on: today(), data }, null, 2)
}

const cell = (v: string | number | null) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }

export function setsToCsv(sets: SetRow[]): string {
  const head = ['Date', 'Exercise', 'Muscle', 'Set', 'Weight (kg)', 'Weight is', 'Reps', 'Seconds', 'Planned weight (kg)', 'Planned reps or seconds', 'Status', 'Could do more', 'Stand in weight']
  const rows = sets.filter((s) => !s.deleted)
    .sort((a, b) => a.local_date.localeCompare(b.local_date) || a.exercise_id.localeCompare(b.exercise_id) || a.set_no - b.set_no)
    .map((s) => {
      const e = exercise(s.exercise_id), timed = e.kind === 'time'
      return [s.local_date, e.name, muscleLabel(e.muscle), s.set_no, s.weight_kg, e.load, timed ? null : s.reps, timed ? s.reps : null, s.planned_weight_kg, s.planned_reps, s.status, s.effort == null ? null : EFFORT[s.effort], s.placeholder ? 'yes' : 'no']
    })
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}
export const exportSetsCsv = async () => setsToCsv(await db().sets.toArray())

export type Delivery = 'shared' | 'downloaded' | 'cancelled'
/** Opens the share sheet when the phone can share this file, otherwise downloads it. */
export async function deliver(name: string, type: string, text: string): Promise<Delivery> {
  const file = new File([text], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared' }
    catch (e) { if (e instanceof Error && e.name === 'AbortError') return 'cancelled' }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
