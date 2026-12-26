import { afterEach, describe, expect, it } from 'vitest'
import { OUTPUT, type AiOutput } from '@/ai/contract'
import { draftOf } from '@/screens/guide/NewExercise.draft'
import { ARMS, BASES, CHOICES, GEARS, LEGS, TRUNKS } from '@/screens/guide/figure/choices'
import { buildFigure, tidy, type FigureSpec } from '@/screens/guide/figure/custom'
import { solve } from '@/screens/guide/figure/rig'
import { allExercises, exercise, hasExercise, isBuiltIn } from './exercises'
import { GUIDES } from './guides'
import { ownId, readFigure, registerOwn, toExercise } from './own'
import type { OwnExercise } from './types'

const spec: FigureSpec = { base: 'split', arms: 'hang', legs: 'lunge', trunk: 'still', gear: 'dumbbells', view: 'side', one_side: true, go: 'Lower', back: 'Push up' }
const row = (o: Partial<OwnExercise> = {}): OwnExercise => ({
  id: '11111111-2222-4333-8444-555555555555', user_id: 'u', updated_at: '', deleted: false, name: 'Split squat', muscle: 'legs', helps: ['abs'], needs: ['dumbbells', 'moon_boots'], kind: 'weight', load: 'per hand', per_side: true, step: 2.5,
  guide: { steps: ['One.', 'Two.', 'Three.'], mistakes: ['A.', 'B.'], feel: 'Here.' }, figure: { ...spec }, ...o,
})
const id = ownId(row().id)
afterEach(() => registerOwn([]))

describe('own exercises', () => {
  it('works like a built in one, but the AI on the server does not get it', () => {
    registerOwn([row()])
    expect(exercise(id)).toEqual({ id, name: 'Split squat', muscle: 'legs', kind: 'weight', load: 'per hand', step: 2.5, perSide: true, works: { legs: 1, abs: 0.5 }, needs: ['dumbbells'] })
    expect(id.length).toBeLessThanOrEqual(60); expect(hasExercise(id)).toBe(true); expect(isBuiltIn(id)).toBe(false)
    expect(allExercises().some((e) => e.id === id)).toBe(true); expect(GUIDES[id].steps).toHaveLength(3)
  })
  it('leaves the lists when removed, and keeps its name for the history', () => {
    registerOwn([row({ deleted: true })])
    expect(allExercises().some((e) => e.id === id)).toBe(false); expect(exercise(id).name).toBe('Split squat')
    registerOwn([]); expect(GUIDES[id]).toBeUndefined(); expect(exercise(id).name).toBe('Your own exercise')
  })
  it('does not draw choices it does not know', () => {
    expect(readFigure({ ...spec, arms: 'wave' })).toBeNull(); expect(readFigure(null)).toBeNull(); expect(readFigure('x')).toBeNull(); expect(readFigure(spec)).toEqual(spec)
  })
  it('turns an answer of the AI into a row', () => {
    const answer: AiOutput<'exercise'> = { motion: 'Down and up.', known: true, name: ' Split squat ', muscle: 'legs', helps: ['legs', 'abs'], needs: ['dumbbells'], kind: 'weight', per_hand: true, per_side: true, steps: ['One.', 'Two.', 'Three.'], mistakes: ['A.', 'B.'], feel: 'Here.', ...spec, drawing_fits: true }
    expect(OUTPUT.exercise.safeParse(answer).success).toBe(true)
    expect(toExercise(draftOf(answer, row().id))).toMatchObject({ name: 'Split squat', works: { legs: 1, abs: 0.5 }, load: 'per hand' })
    expect(draftOf({ ...answer, drawing_fits: false }, 'x').figure).toBeNull()
    // Nothing moves here, so there is no drawing
    expect(draftOf({ ...answer, arms: 'overhead', legs: 'still' }, 'x').figure).toBeNull()
    expect(draftOf({ ...answer, go: 'Lower down and press up', back: ', ' }, 'x').figure).toMatchObject({ go: 'Lower down', back: 'Back slowly' })
  })
})

describe('drawings of own exercises', () => {
  it('are possible for every choice the AI can make', () => {
    const problems: string[] = []
    for (const base of CHOICES.base) for (const arms of CHOICES.arms) for (const legs of CHOICES.legs) for (const trunk of CHOICES.trunk) for (const one_side of [false, true]) {
      const wanted = { ...spec, base, arms, legs, trunk, one_side, gear: 'barbell' as const }, fig = buildFigure(wanted, 'legs')
      for (const t of [0, 0.5, 1]) {
        const b = solve(fig.at(t, 1)), miss = Math.max(b.r.miss, b.l.miss, b.legR.miss, b.legL.miss), low = Math.min(b.head[1], b.legR.knee[1], b.legL.knee[1], b.hip[1])
        if (!Number.isFinite(b.r.grip[0] + b.l.grip[1] + b.legR.toe[0]) || miss > 6 || low < 0) { problems.push(`${Object.values(tidy(wanted)).slice(0, 4).join(' ')} at ${t}: miss ${miss.toFixed(1)}, lowest ${low.toFixed(1)}`); break }
      }
      fig.gear?.(solve(fig.at(0, 1)), 0)
    }
    expect([...new Set(problems)].slice(0, 12)).toEqual([])
  })
  it('explain every choice to the AI', () => { for (const o of [BASES, ARMS, LEGS, TRUNKS, GEARS]) for (const [k, v] of Object.entries(o)) expect(v.length, k).toBeGreaterThan(4) })
})
