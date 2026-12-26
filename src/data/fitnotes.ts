import { EXERCISES, type Exercise } from './exercises'
import type { SetRow, Workout } from './types'
import { addDays, daysBetween, fromDate, toDate, weekdayOf } from '@/lib/dates'
import { db, save, stableId, userId } from '@/lib/db'
import { groupSessions, workingWeight } from '@/rules/target'

export interface ImportedSet { date: string; exercise_id: string; set_no: number; weight_kg: number | null; reps: number; placeholder: boolean }
export interface Problem { line: number; text: string }
export interface UnknownName { name: string; sets: number }
export interface Parsed { sets: ImportedSet[]; unknown: UnknownName[]; problems: Problem[] }
export interface StartWeight { exercise_id: string; weight_kg: number; date: string }
export interface Preview {
  /** Sets the app understood in the file */
  total: number; days: number; exercises: number
  from: string | null; to: string | null
  newSets: number; newDays: number
  /** Sets that an earlier import already brought in */
  alreadyHere: number
  /** Days that were logged in the app. Nothing on them is touched. */
  keptDays: string[]
  placeholders: number
  unknown: UnknownName[]; problems: Problem[]
  startWeights: StartWeight[]
  run: () => Promise<{ sets: number; days: number }>
}

const COLUMNS = ['date', 'exercise', 'weight', 'weight unit', 'reps', 'time'] as const
type Column = (typeof COLUMNS)[number]
/** FitNotes always wants a weight, so 1 kg on these only stands in for no weight. */
const STAND_IN = new Set(['plank', 'leg_raise', 'cable_crunch'])
const LB = 0.45359237
const MAX_SETS = 30, MAX_NUMBER = 1000

const byName = new Map<string, Exercise>()
for (const e of EXERCISES) for (const n of [e.name, ...(e.aliases ?? [])]) byName.set(n.toLowerCase(), e)

/** Splits CSV text into rows, with the line each one starts on. Quoted fields may hold commas, quotes and line breaks. */
export function readCsv(text: string): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = []
  let cells: string[] = [], cell = '', quoted = false, line = 1, start = 1
  const endRow = () => { cells.push(cell); if (cells.some((c) => c.trim())) rows.push({ line: start, cells }); cells = []; cell = '' }
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (c === '\n') line++
    if (quoted) {
      if (c !== '"') cell += c
      else if (src[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { cells.push(cell); cell = '' }
    else if (c === '\n') { endRow(); start = line }
    else cell += c
  }
  endRow()
  return rows
}

/** "0:01:30" is 90 seconds, "1:30" too. null when there is no time. */
export function toSeconds(time: string): number | null {
  if (!/^\d+(:\d{1,2}){1,2}$/.test(time)) return null
  return time.split(':').reduce((total, part) => total * 60 + Number(part), 0)
}

const numberIn = (s: string) => (s === '' ? null : Number(s))
const inRange = (n: number | null): n is number => n != null && n >= 0 && n <= MAX_NUMBER
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '2015-01-01' && s < '2100-01-01' && toDate(fromDate(s)) === s

/** Returns the values of one row, or a sentence that says what is wrong with it. */
function readValues(e: Exercise, get: (c: Column) => string): Pick<ImportedSet, 'weight_kg' | 'reps' | 'placeholder'> | string {
  const raw = numberIn(get('weight')), unit = get('weight unit').toLowerCase()
  if (unit && !/^(kg|lb)s?$/.test(unit)) return `unknown weight unit "${unit}"`
  const weight = raw != null && unit.startsWith('lb') ? Math.round(raw * LB * 100) / 100 : raw
  if (weight != null && !inRange(weight)) return 'the weight is not a number the app can use'
  const reps = e.kind === 'time' ? toSeconds(get('time')) : numberIn(get('reps'))
  if (reps == null) return e.kind === 'time' ? 'no time' : 'no reps'
  if (!inRange(reps) || !Number.isInteger(reps)) return e.kind === 'time' ? 'the time is too long' : 'the reps are not a number the app can use'
  const placeholder = raw === 1 && (STAND_IN.has(e.id) || reps === 1)
  const noWeight = e.kind === 'time' || (e.kind === 'bodyweight' && (placeholder || !weight))
  return { weight_kg: noWeight ? null : weight, reps, placeholder }
}

/** Reads the export. Rows that cannot be used are listed, never dropped silently. */
export function parseFitNotes(csv: string): Parsed {
  const [head, ...rows] = readCsv(csv)
  const names = (head?.cells ?? []).map((h) => h.trim().toLowerCase())
  const at = Object.fromEntries(COLUMNS.map((c) => [c, names.indexOf(c)])) as Record<Column, number>
  const missing = COLUMNS.filter((c) => at[c] < 0)
  if (missing.length) throw new Error(`This does not look like a FitNotes export. Missing columns: ${missing.join(', ')}.`)

  const sets: ImportedSet[] = [], problems: Problem[] = []
  const unknown = new Map<string, number>(), counts = new Map<string, number>()
  for (const { line, cells } of rows) {
    const get = (c: Column) => (cells[at[c]] ?? '').trim()
    const name = get('exercise'), date = get('date')
    const problem = (text: string) => problems.push({ line, text: name ? `${name}: ${text}` : text })
    if (!name) { problem('no exercise name'); continue }
    const e = byName.get(name.toLowerCase())
    if (!e) { unknown.set(name, (unknown.get(name) ?? 0) + 1); continue }
    if (!validDate(date)) { problem(`"${date}" is not a date the app can use`); continue }
    const values = readValues(e, get)
    if (typeof values === 'string') { problem(values); continue }
    const key = `${date} ${e.id}`, set_no = (counts.get(key) ?? 0) + 1
    if (set_no > MAX_SETS) { problem(`more than ${MAX_SETS} sets in one day`); continue }
    counts.set(key, set_no)
    sets.push({ date, exercise_id: e.id, set_no, ...values })
  }
  return { sets, problems, unknown: [...unknown].map(([name, n]) => ({ name, sets: n })) }
}

async function toRows(sets: ImportedSet[]): Promise<{ workouts: Workout[]; sets: SetRow[] }> {
  const user = userId(), row = { user_id: user, updated_at: '', deleted: false }
  const ids = new Map(await Promise.all([...new Set(sets.map((s) => s.date))].map(async (d) => [d, await stableId(`fitnotes:${user}:${d}`)] as const)))
  return {
    workouts: [...ids].map(([local_date, id]) => ({ ...row, id, local_date, plan_weekday: null, focus_id: null, source: 'fitnotes', note: '', finished_at: null })),
    sets: await Promise.all(sets.map(async ({ date, ...s }) => {
      const workout_id = ids.get(date)!
      return { ...row, ...s, id: await stableId(`${workout_id}:${s.exercise_id}:${s.set_no}`), workout_id, local_date: date, planned_weight_kg: null, planned_reps: null, rep_range: null, effort: null, status: 'done' as const, done_at: null }
    })),
  }
}

/** Keeps only what is new. Rows that exist stay as they are, even if they were edited or deleted since. */
async function onlyNew(all: { workouts: Workout[]; sets: SetRow[] }) {
  const dates = all.workouts.map((w) => w.local_date)
  const appDays = new Set((await db().workouts.where('local_date').anyOf(dates).toArray()).filter((w) => w.source === 'app' && !w.deleted).map((w) => w.local_date))
  const oldWorkouts = await db().workouts.bulkGet(all.workouts.map((w) => w.id)), oldSets = await db().sets.bulkGet(all.sets.map((s) => s.id))
  const deletedDays = new Set(oldWorkouts.flatMap((w) => (w?.deleted ? [w.id] : [])))
  const free = all.sets.filter((s) => !appDays.has(s.local_date))
  const known = new Set(oldSets.flatMap((s) => (s ? [s.id] : [])))
  const sets = free.filter((s) => !known.has(s.id) && !deletedDays.has(s.workout_id))
  const used = new Set(sets.map((s) => s.workout_id))
  return {
    sets, days: used.size, alreadyHere: free.length - sets.length, keptDays: [...appDays].sort(),
    workouts: all.workouts.filter((w, i) => used.has(w.id) && !oldWorkouts[i]),
  }
}

/** The working weight of the last real session of each lift. */
export function startWeights(sets: SetRow[]): StartWeight[] {
  return [...new Set(sets.map((s) => s.exercise_id))].flatMap((exercise_id) => {
    const last = groupSessions(sets.filter((s) => s.exercise_id === exercise_id)).at(-1), weight_kg = last ? workingWeight(last.sets) : 0
    return last && weight_kg > 0 ? [{ exercise_id, weight_kg, date: last.date }] : []
  })
}

/** Reads the file and says what an import would do. Nothing is saved until run() is called. */
export async function preview(csv: string): Promise<Preview> {
  const parsed = parseFitNotes(csv)
  const rows = await toRows(parsed.sets)
  const fresh = await onlyNew(rows)
  const dates = rows.workouts.map((w) => w.local_date).sort()
  return {
    total: rows.sets.length, days: dates.length, exercises: new Set(rows.sets.map((s) => s.exercise_id)).size,
    from: dates[0] ?? null, to: dates.at(-1) ?? null,
    newSets: fresh.sets.length, newDays: fresh.days, alreadyHere: fresh.alreadyHere, keptDays: fresh.keptDays,
    placeholders: rows.sets.filter((s) => s.placeholder).length,
    unknown: parsed.unknown, problems: parsed.problems, startWeights: startWeights(rows.sets),
    run: async () => {
      const now = await onlyNew(rows)
      if (now.workouts.length) await save('workouts', now.workouts)
      if (now.sets.length) await save('sets', now.sets)
      return { sets: now.sets.length, days: now.days }
    },
  }
}

/** This Monday when `date` is one, otherwise the next, and the ones after it. */
export const mondaysFrom = (date: string, count: number) => Array.from({ length: count }, (_, i) => addDays(date, ((8 - weekdayOf(date)) % 7) + i * 7))
/** Two easier weeks are suggested after more than 28 days without training. */
export const suggestEasyWeeks = (lastTrained: string | null, date: string) => lastTrained != null && daysBetween(lastTrained, date) > 28
