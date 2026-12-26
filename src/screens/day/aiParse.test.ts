import { describe, expect, it } from 'vitest'
import { INPUT, type AiOutput } from '@/ai/contract'
import { exercise } from '@/data/exercises'
import { parseInput, readAnswer } from './aiParse'
import type { Entry } from './model'

type Said = AiOutput<'parse'>['entries'][number]
const lift = exercise('lat_pulldown')
const said = (exercise_id: string, sets: Said['sets'], skipped = false): Said => ({ exercise_id, skipped, sets })
const answer = (entries: Said[], unclear: string | null = null): AiOutput<'parse'> => ({ entries, unclear })
const entry = { exercise: lift, target: { weight_kg: 40, reps: 10, trend: 'same', reason: '' }, slots: [1, 2, 3].map((no) => ({ no, row: null })) } satisfies Pick<Entry, 'exercise' | 'target' | 'slots'>

it('sends only this exercise and fits what the server accepts', () => {
  const input = parseInput(`  first two ok ${'x'.repeat(500)}`, entry)
  expect(input.exercises).toEqual([{ id: 'lat_pulldown', sets: 3, reps: 10, weight: 40 }])
  expect(INPUT.parse.safeParse(input).success).toBe(true)
  expect(INPUT.parse.safeParse(parseInput('x', { ...entry, target: null })).success).toBe(true)
})

describe('reading the answer', () => {
  it('leaves out other exercises and says so', () => {
    const { said: s, note } = readAnswer(answer([said('lat_pulldown', [{ weight: 25, reps: 8 }]), said('cable_row', [{ weight: 30, reps: 8 }])]), lift)
    expect(s).toEqual({ type: 'sets', sets: [{ weight: 25, reps: 8 }] })
    expect(note).toBe('Anything about other exercises was left out.')
  })
  it('is unknown when nothing is about this exercise', () => {
    expect(readAnswer(answer([said('cable_row', [{ weight: 30, reps: 8 }])]), lift).said).toEqual({ type: 'unknown' })
    expect(readAnswer(answer([], '20 could be weight or reps'), lift)).toEqual({ said: { type: 'unknown' }, note: 'Not clear: 20 could be weight or reps' })
  })
  it('joins sets listed in two parts and refuses more than ten', () => {
    const two = said('lat_pulldown', [{ weight: 25, reps: 8 }, { weight: 22.555, reps: 7 }])
    expect(readAnswer(answer([two, two]), lift).said).toMatchObject({ sets: [{ weight: 25 }, { weight: 22.56 }, {}, {}] })
    expect(readAnswer(answer(Array.from({ length: 6 }, () => two)), lift).said).toEqual({ type: 'unknown' })
  })
  it('skips only when that is all it says', () => {
    expect(readAnswer(answer([said('lat_pulldown', [], true)]), lift).said).toEqual({ type: 'skip' })
    expect(readAnswer(answer([said('lat_pulldown', [])]), lift).said).toEqual({ type: 'unknown' })
    expect(readAnswer(answer([said('lat_pulldown', [], true), said('lat_pulldown', [{ weight: 20, reps: 5 }])]), lift).said).toMatchObject({ type: 'sets' })
  })
  it('never gives a timed exercise a weight, and never fills in a missing one', () => {
    expect(readAnswer(answer([said('plank', [{ weight: 10, reps: 45 }])]), exercise('plank')).said).toEqual({ type: 'sets', sets: [{ weight: null, reps: 45 }] })
    expect(readAnswer(answer([said('lat_pulldown', [{ weight: null, reps: 8 }])]), lift).said).toEqual({ type: 'sets', sets: [{ weight: null, reps: 8 }] })
  })
})
