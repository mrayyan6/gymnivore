import type { Exercise } from '@/data/exercises'
import type { SetRow } from '@/data/types'

type Shown = Pick<Exercise, 'kind' | 'load' | 'perSide'>

/** "40 kg x 11", "12 reps" or "45 seconds" */
export function amount(ex: Pick<Exercise, 'kind'>, weight: number | null, reps: number | null): string {
  const n = reps ?? 0
  if (ex.kind === 'time') return `${n} seconds`
  return weight ? `${weight} kg x ${n}` : `${n} ${n === 1 ? 'rep' : 'reps'}`
}

/** How to read the number: "per hand", "added weight", "each side" */
export function amountNote(ex: Shown, weight: number | null): string {
  const load = ex.load === 'per hand' ? 'per hand' : ex.load === 'added' && weight ? 'added weight' : ''
  return [load, ex.perSide ? 'each side' : ''].filter(Boolean).join(', ')
}

export const rowText = (ex: Pick<Exercise, 'kind'>, row: SetRow) =>
  row.status === 'skipped' ? 'Skipped' : row.placeholder ? `${row.reps ?? 0} reps, no weight logged` : amount(ex, row.weight_kg, row.reps)

/** "40 kg x 10, 10, 9", or every set in full when the weights differ */
export function setsText(ex: Pick<Exercise, 'kind'>, sets: Pick<SetRow, 'weight_kg' | 'reps'>[]): string {
  if (!sets.length) return ''
  const [first, ...rest] = sets
  const even = rest.every((s) => (s.weight_kg ?? 0) === (first.weight_kg ?? 0))
  if (!even) return sets.map((s) => amount(ex, s.weight_kg, s.reps)).join(', ')
  const all = sets.map((s) => s.reps ?? 0).join(', ')
  if (ex.kind === 'time') return `${all} seconds`
  return first.weight_kg ? `${first.weight_kg} kg x ${all}` : `${all} reps`
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
