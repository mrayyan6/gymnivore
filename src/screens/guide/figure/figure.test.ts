import { describe, expect, it } from 'vitest'
import { EXERCISES } from '@/data/exercises'
import { FIGURES } from './figures'
import { BONE, len, solve, sub, type V } from './rig'
import { frame, scene } from './scene'
import { clock, period } from './time'

const TIMES = Array.from({ length: 21 }, (_, i) => i / 20)
const bodies = (id: string) => ([1, -1] as const).flatMap((side) => TIMES.map((t) => solve(FIGURES[id]!.at(t, side))))
const moved = (list: V[]) => Math.max(...list.map((p) => len(sub(p, list[0]!))))

describe('exercise figures', () => {
  it('has a figure for every exercise and no others', () => expect(Object.keys(FIGURES).sort()).toEqual(EXERCISES.map((e) => e.id).sort()))

  it.each(EXERCISES.map((e) => [e.id, e] as const))('%s is a possible movement', (id, ex) => {
    for (const b of bodies(id)) {
      for (const a of [b.r, b.l]) {
        expect(a.miss, 'hand reaches its place').toBeLessThan(1)
        expect(len(sub(a.el, a.sh))).toBeCloseTo(BONE.upperArm, 3)
        expect(len(sub(a.wr, a.el))).toBeCloseTo(BONE.forearm, 3)
        expect(a.grip[1], 'hand above the floor').toBeGreaterThan(1)
      }
      for (const l of [b.legR, b.legL]) {
        expect(l.miss, 'foot reaches its place').toBeLessThan(1)
        expect(len(sub(l.knee, l.hip))).toBeCloseTo(BONE.thigh, 3)
        expect(len(sub(l.ankle, l.knee))).toBeCloseTo(BONE.shin, 3)
        expect(Math.min(l.toe[1], l.heel[1], l.knee[1]), 'leg above the floor').toBeGreaterThan(0)
      }
    }
    const f = frame(ex)
    expect(f.w).toBeGreaterThan(100)
    for (const side of [1, -1] as const) for (const t of [0, 0.5, 1]) for (const s of scene(ex, t, side).shapes) expect(s.d).not.toMatch(/NaN|Infinity/)
  })

  it('keeps still what must be still', () => {
    const right = (id: string, f: (b: ReturnType<typeof solve>) => V) => moved(TIMES.map((t) => f(solve(FIGURES[id]!.at(t, 1)))))
    for (const id of ['barbell_curl', 'hammer_curl', 'cable_curl', 'incline_db_curl', 'preacher_curl', 'pushdown', 'vbar_pushdown', 'reverse_pushdown', 'wrist_curl']) expect(right(id, (b) => b.r.el), `${id} elbow`).toBeLessThan(0.1)
    for (const id of ['pull_up', 'push_up', 'knee_raise', 'leg_raise']) expect(right(id, (b) => b.r.grip), `${id} hand`).toBeLessThan(0.1)
    for (const id of ['back_squat', 'smith_squat', 'hack_squat', 'romanian_deadlift', 'hip_thrust', 'push_up', 'bench_press', 'pendlay_row']) expect(right(id, (b) => b.legR.ankle), `${id} foot`).toBeLessThan(0.1)
    expect(right('calf_raise', (b) => b.legR.ball)).toBeLessThan(0.1)
    expect(right('pendlay_row', (b) => b.neck)).toBeLessThan(0.1)
    expect(right('cable_crunch', (b) => b.hip)).toBeLessThan(0.1)
  })

  it('moves the guided bar straight up and down', () => {
    const x = TIMES.map((t) => solve(FIGURES.incline_press!.at(t, 1)).r.grip[0])
    expect(Math.max(...x) - Math.min(...x)).toBeLessThan(0.1)
  })

  it('stops the back extension in a straight line', () => {
    const b = solve(FIGURES.back_extension!.at(0, 1)), leg = sub(b.legR.hip, b.legR.ankle)
    expect((Math.atan2(leg[1], leg[0]) * 180) / Math.PI).toBeCloseTo(45, 0)
  })
})

describe('timing', () => {
  it('goes from start to end and back, and changes sides', () => {
    const p = period(FIGURES.dead_bug!)
    expect(clock(FIGURES.dead_bug!, 0)).toMatchObject({ t: 0, cue: 'Start', side: 1 })
    expect(clock(FIGURES.dead_bug!, p).side).toBe(-1)
    expect(clock(FIGURES.bench_press!, 700 + 2000 + 1).t).toBe(1)
    expect(clock(FIGURES.bench_press!, p - 1).t).toBeCloseTo(0, 2)
    expect(clock(FIGURES.plank!, 2500)).toMatchObject({ t: 0, cue: 'Hold still' })
  })
})
