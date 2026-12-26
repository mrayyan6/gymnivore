import type { AiInput, AiOutput } from '@/ai/contract'
import type { Exercise } from '@/data/exercises'
import type { Parsed, ParsedSet } from '@/rules/parse'
import { doneValues, type Entry } from './model'

const MAX_TEXT = 400, MAX_SETS = 10

/** Only this exercise's plan is sent, the same plan the phone's own reader uses. */
export const parseInput = (text: string, entry: Pick<Entry, 'exercise' | 'target' | 'slots'>): AiInput<'parse'> =>
  ({ text: text.trim().slice(0, MAX_TEXT), exercises: [{ id: entry.exercise.id, sets: entry.slots.length, ...doneValues(entry) }] })

export interface AiSaid { said: Exclude<Parsed, { type: 'choose' }>; note: string }

/** Keeps what the answer says about this exercise. Everything else is left out and mentioned in the note. */
export function readAnswer({ entries, unclear }: AiOutput<'parse'>, ex: Pick<Exercise, 'id' | 'kind'>): AiSaid {
  const mine = entries.filter((e) => e.exercise_id === ex.id)
  const note = [unclear?.trim() && `Not clear: ${unclear.trim()}`, mine.length < entries.length && 'Anything about other exercises was left out.'].filter(Boolean).join(' ')
  const sets = mine.flatMap((e) => (e.skipped ? [] : e.sets)).map((s): ParsedSet => ({ weight: ex.kind === 'time' || s.weight === null ? null : Math.round(s.weight * 100) / 100, reps: s.reps }))
  if (sets.length > 0 && sets.length <= MAX_SETS) return { said: { type: 'sets', sets }, note }
  return { said: { type: mine.length > 0 && mine.every((e) => e.skipped) ? 'skip' : 'unknown' }, note }
}
