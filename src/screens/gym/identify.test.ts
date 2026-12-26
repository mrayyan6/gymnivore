import { describe, expect, it } from 'vitest'
import type { AiOutput } from '@/ai/contract'
import { NAME_MAX } from './gym'
import { nameFrom, readMachine, typeAfterRename } from './identify'

type Machine = AiOutput<'machine'>
const answer = (types: Machine['candidates'][number]['type'][], o: Partial<Machine> = {}): Machine => ({ candidates: types.map((type) => ({ type, evidence: `sees ${type}` })), label_text: null, problem: 'none', ...o })

describe('reading a machine answer', () => {
  it('offers known types once, in order, without a problem', () => {
    const r = readMachine(answer(['leg_press', 'unknown', 'leg_press'], { label_text: ' LEG PRESS ' }))
    expect(r).toEqual({ guesses: [{ type: 'leg_press', evidence: 'sees leg_press' }], label: 'LEG PRESS', problem: null })
  })
  it('says so when nothing is known', () => {
    for (const r of [readMachine(answer(['unknown'])), readMachine(answer([]))]) { expect(r.guesses).toEqual([]); expect(r.problem).toContain('does not know') }
  })
  it('asks for another photo and still shows the guesses', () => {
    expect(readMachine(answer(['leg_curl'], { problem: 'blurry' }))).toMatchObject({ guesses: [{ type: 'leg_curl' }], problem: expect.stringMatching(/blurry.*angle.*label/) })
    expect(readMachine(answer(['leg_curl'], { problem: 'several_machines' })).problem).toMatch(/several machines.*label/)
  })
  it('offers nothing when it is not equipment', () => expect(readMachine(answer(['leg_curl'], { problem: 'not_equipment' })).guesses).toEqual([]))
})

it('keeps the chosen type while the name is edited', () => {
  expect(typeAfterRename('chest_press_machine', 'chest_press_machine', 'Technogym 5')).toBe('chest_press_machine')
  expect(typeAfterRename('chest_press_machine', 'chest_fly_machine', 'Pec deck 2')).toBe('chest_fly_machine')
  expect(typeAfterRename('chest_press_machine', 'other', 'Pec deck 2')).toBe('other')
  expect(typeAfterRename('chest_press_machine', 'chest_fly_machine', 'Technogym 5')).toBe('chest_press_machine')
  expect(typeAfterRename(null, 'leg_press', 'Leg press')).toBeNull()
})

it('makes a name that fits the database', () => {
  expect(nameFrom(' PEC \n DECK ')).toBe('PEC DECK')
  expect(nameFrom('  ', 'Leg press')).toBe('Leg press')
  expect(nameFrom('x'.repeat(120))).toHaveLength(NAME_MAX)
})
