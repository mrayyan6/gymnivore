import type { AiOutput } from '@/ai/contract'
import type { EquipmentType } from '@/data/exercises'
import { NAME_MAX, OTHER, suggestTypes, TYPES } from './gym'

export interface Guess { type: EquipmentType; evidence: string }
export interface Identified { guesses: Guess[]; label: string; problem: string | null }

const PROBLEMS: Record<Exclude<AiOutput<'machine'>['problem'], 'none'>, string> = {
  blurry: 'The photo is too blurry to be sure. Try another angle, or take a photo of the instruction label.',
  several_machines: 'The photo shows several machines. Take one of only this machine, or of its instruction label.',
  not_equipment: 'No gym equipment was found in this photo. Try another angle, or take a photo of the instruction label.',
}
const UNKNOWN = 'The AI does not know this machine. Try another angle or the instruction label, or add it by hand.'

/** Turns the answer into choices. Only types the app knows are offered, each one once. */
export function readMachine({ candidates, label_text, problem }: AiOutput<'machine'>): Identified {
  const known = candidates.filter((c): c is Guess => (TYPES as string[]).includes(c.type))
  const guesses = problem === 'not_equipment' ? [] : known.filter((c, i) => known.findIndex((x) => x.type === c.type) === i).slice(0, 3)
  return { guesses, label: label_text?.trim() ?? '', problem: problem !== 'none' ? PROBLEMS[problem] : guesses.length ? null : UNKNOWN }
}

/** The chosen type after the name was edited. A choice that is still on offer is kept. Without a photo, the user picks again. */
export function typeAfterRename(guess: EquipmentType | null, type: string | null, name: string): string | null {
  if (!guess) return null
  return type === OTHER || (suggestTypes(name) as (string | null)[]).includes(type) ? type : guess
}

/** A name that fits the database: the text on the machine, or the fallback. */
export const nameFrom = (label: string, fallback = '') => label.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim() || fallback
