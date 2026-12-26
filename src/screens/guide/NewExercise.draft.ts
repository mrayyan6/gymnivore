import type { AiOutput } from '@/ai/contract'
import { readFigure } from '@/data/own'
import type { OwnExercise } from '@/data/types'
import { HOLDS, type FigureSpec } from './figure/custom'

export type Draft = Omit<OwnExercise, 'user_id' | 'updated_at' | 'deleted' | 'figure'> & { figure: FigureSpec | null }

/** A drawing in which nothing moves would teach nothing. */
const moves = (a: Pick<FigureSpec, 'base' | 'arms' | 'legs' | 'trunk'>) => a.legs !== 'still' || a.trunk !== 'still' || !HOLDS.has(a.arms) || a.base === 'push_up'
/** Used when the AI forgot to name the equipment */
const NEEDS: Record<FigureSpec['gear'], string[]> = { none: [], dumbbells: ['dumbbells'], one_dumbbell: ['dumbbells'], barbell: ['barbell'], cable_high: ['cable_station'], cable_middle: ['cable_station'], cable_low: ['cable_station'] }
/** One short cue, also when the AI wrote two in one */
const cue = (text: string, otherwise: string) => { const first = text.split(/,| and /)[0].trim().replace(/\.$/, ''); return first ? first[0].toUpperCase() + first.slice(1) : otherwise }

/** The AI's answer as a row that can be saved. Everything in it can still be changed. */
export function draftOf(a: AiOutput<'exercise'>, id: string): Draft {
  const { base, arms, legs, trunk, gear, view, one_side, go, back } = a
  return {
    id, name: a.name.trim(), muscle: a.muscle, helps: a.helps.filter((m) => m !== a.muscle).slice(0, 3), needs: a.needs.length ? a.needs : NEEDS[a.gear], kind: a.kind,
    load: a.kind === 'time' ? 'none' : a.kind === 'bodyweight' ? 'added' : a.per_hand ? 'per hand' : 'total', per_side: a.per_side, step: 2.5,
    guide: { steps: a.steps, mistakes: a.mistakes, feel: a.feel }, figure: a.drawing_fits && (moves(a) || a.kind === 'time') ? readFigure({ base, arms, legs, trunk, gear, view, one_side, go: cue(go, 'Go'), back: cue(back, 'Back slowly') }) : null,
  }
}
