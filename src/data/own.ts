import { setOwnExercises, type EquipmentType, type Exercise, EQUIPMENT_TYPES } from './exercises'
import { GUIDES, type Guide } from './guides'
import type { OwnExercise } from './types'
import { CHOICES } from '@/screens/guide/figure/choices'
import { buildFigure, type FigureSpec } from '@/screens/guide/figure/custom'
import { FIGURES } from '@/screens/guide/figure/figures'
import { forget } from '@/screens/guide/figure/scene'

export const ownId = (id: string) => `my_${id.replaceAll('-', '')}`

/** Saved choices for the drawing, or null when something in them is not known here. */
export function readFigure(raw: unknown): FigureSpec | null {
  const f = raw as FigureSpec | null
  if (!f || typeof f !== 'object') return null
  const known = (Object.keys(CHOICES) as (keyof typeof CHOICES)[]).every((k) => (CHOICES[k] as string[]).includes(f[k]))
  return known ? { ...f, one_side: f.one_side === true, go: String(f.go || 'Go').slice(0, 24), back: String(f.back || 'Back slowly').slice(0, 24) } : null
}

export function toExercise(row: Pick<OwnExercise, 'id' | 'name' | 'muscle' | 'helps' | 'needs' | 'kind' | 'load' | 'per_side' | 'step'>): Exercise {
  return {
    id: ownId(row.id), name: row.name, muscle: row.muscle, kind: row.kind, load: row.load, step: row.step, ...(row.per_side ? { perSide: true } : {}),
    works: { [row.muscle]: 1, ...Object.fromEntries(row.helps.filter((m) => m !== row.muscle).map((m) => [m, 0.5])) },
    needs: row.needs.filter((n): n is EquipmentType => Object.hasOwn(EQUIPMENT_TYPES, n)),
  }
}

/** Makes the user's own exercises known to every screen, with their steps and drawing. */
export function registerOwn(rows: OwnExercise[]) {
  for (const id of Object.keys(FIGURES)) if (id.startsWith('my_')) { delete FIGURES[id]; forget(id) }
  for (const id of Object.keys(GUIDES)) if (id.startsWith('my_')) delete GUIDES[id]
  for (const row of rows) {
    const id = ownId(row.id), figure = readFigure(row.figure), { steps, mistakes, feel } = row.guide
    if (figure) FIGURES[id] = buildFigure(figure, row.muscle)
    if (steps?.length && mistakes?.length && feel) GUIDES[id] = { steps, mistakes: mistakes as Guide['mistakes'], feel }
  }
  setOwnExercises(rows.map((row) => ({ exercise: toExercise(row), removed: row.deleted })))
}
