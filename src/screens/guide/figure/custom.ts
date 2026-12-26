import type { Muscle } from '@/data/types'
import type { ARMS, BASES, GEARS, LEGS, TRUNKS } from './choices'
import { barbell, box, cable, type Camera, dumbbell, type Part, rod } from './draw'
import { FIGURES, type Fig } from './figures'
import { add, type Arm, type Body, go, type Leg, lerp, mul, type Pose, sin, type V } from './rig'

export interface FigureSpec {
  base: keyof typeof BASES; arms: keyof typeof ARMS; legs: keyof typeof LEGS; trunk: keyof typeof TRUNKS; gear: keyof typeof GEARS
  view: 'side' | 'front' | 'back'
  /** Only the right side works */
  one_side: boolean
  /** Words for the way there and the way back */
  go: string; back: string
}

const VIEW: Record<FigureSpec['view'], Camera> = { side: { yaw: 28, pitch: 10 }, front: { yaw: 60, pitch: 13 }, back: { yaw: -34, pitch: 10 } }
/** Upper body from upright. Forwards is plus. */
const LEAN: Record<FigureSpec['base'], number> = { stand: 2, bent_over: 72, split: 4, sit: -6, incline: -50, lie_back: -90, floor: -90, lie_front: 88, kneel: 4, hang: 3, push_up: 0 }
/** These start with the weight up, so the first half of a rep is the slow way down. */
const DOWN_FIRST = { arms: ['press_front', 'skull_crusher', 'pullover'], legs: ['squat', 'lunge', 'hinge'] }

const rel = (a: V, b: V, pole: V, t: number): Arm => ({ to: [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], pole, rel: true })
/** t is 0 when the muscle is long and 1 when it has done its work. */
function armAt(kind: FigureSpec['arms'], t: number, lean: number, floor = false): Arm {
  switch (kind) {
    case 'hang': return { up: [3, 4], bend: 6 }
    case 'hips': return rel([8, -46, 21], [8, -46, 21], [-1, 0, 1], 0)
    case 'at_chest': return rel([17, -13, 5], [17, -13, 5], [0.1, -1, 0.7], 0)
    case 'on_back': return rel([-10, 2, 33], [-10, 2, 33], [-0.7, -1, 0.1], 0)
    case 'overhead': return rel([2, 59, 22], [2, 59, 22], [0.4, -1, 0.7], 0)
    case 'behind_head': return rel([5, 17, 13], [5, 17, 13], [0.7, 0.2, 1], 0)
    case 'curl': return { up: [3, 3], bend: lerp(8, 134, t) }
    case 'press_up': return rel([10, 10, 33], [2, 58, 21], [0.4, -1, 0.7], t)
    // On the floor the elbows stop at the floor, so the weight stays higher.
    case 'press_front': return rel(floor ? [27, -13, 34] : [13, -15, 33], [57, -4, 20], [-0.5, -0.55, 1], t)
    case 'fly': return { up: [90 - lean, lerp(80, 12, t)], bend: lerp(20, 28, t), roll: 90 }
    case 'row': return rel([57, -14, 18], [13, -27, 27], [-1, -0.5, 0.55], t)
    case 'upright_row': return rel([10, -56, 13], [15, -6, 15], [0, 0.5, 1], t)
    case 'pulldown': return rel([10, 53, 36], [14, 0, 36], [-0.35, -1, 0.5], t)
    case 'straight_pulldown': return { up: [lerp(122, 6, t), 2], bend: 11 }
    case 'face_pull': return rel([57, 12, 7], [18, 18, 25], [-0.5, -0.1, 1], t)
    case 'raise_front': return { up: [lerp(6, 90, t) - lean, 4], bend: 8 }
    case 'raise_side': return { up: [10, lerp(8, 84, t)], bend: 15 }
    case 'rear_fly': return { up: [90 - lean, lerp(6, 80, t)], bend: 16, roll: 90 }
    case 'pushdown': return { up: [4, -4], bend: lerp(112, 6, t) }
    case 'overhead_extension': return { up: [lerp(168, 164, t) - lean, -3], bend: lerp(116, 8, t) }
    case 'skull_crusher': return { up: [98 - lean, 2], bend: lerp(98, 6, t) }
    case 'triceps_kickback': return { up: [-6 - lean, 3], bend: lerp(88, 5, t) }
    case 'pullover': return { up: [lerp(172, 94, t) - lean, 0], bend: 14 }
    case 'pull_up': return { up: [180, 10], bend: 5 }
  }
}

const stood: Leg = { to: [0, 7, 13] }
const free = (f: number, bend: number, out = 2): Leg => ({ up: [f, out], bend })
function legsAt(s: FigureSpec, t: number): Pick<Pose, 'hip' | 'leg' | 'legL'> & { lean?: number; heels?: number } {
  const both = (leg: Leg) => ({ leg, legL: leg })
  switch (s.base) {
    case 'lie_back': case 'floor': {
      const y = s.base === 'floor' ? 11 : 53, foot: Leg = { to: s.base === 'floor' ? [46, 7, 15] : [36, 7, 18], pole: [0.3, 1, 0.1] }
      if (s.legs === 'leg_raise') return { hip: [0, y], ...both(free(lerp(98, 172, t), 6)) }
      if (s.legs === 'knee_raise') return { hip: [0, y], ...both(free(lerp(110, 205, t), lerp(40, 115, t))) }
      if (s.legs === 'bridge') return { hip: [0, lerp(11, 38, t)], lean: lerp(-90, -117, t), ...both(foot) }
      return { hip: [0, y], ...both(foot) }
    }
    case 'incline': return { hip: [0, 50], ...both({ to: [42, 7, 18] }) }
    case 'lie_front': return { hip: [0, 62], ...both(free(-88, s.legs === 'leg_curl' ? lerp(6, 112, t) : 5, 3)) }
    case 'sit': return { hip: [0, 50], ...both(s.legs === 'leg_extension' ? free(88, lerp(95, 6, t), 3) : s.legs === 'knee_raise' ? free(lerp(88, 125, t), 90, 3) : { to: [43, 7, 13] }) }
    case 'kneel': return { hip: [0, 49], ...both({ up: [2, 5], bend: 88, foot: -165 }) }
    case 'split': return { hip: [0, s.legs === 'still' ? 74 : lerp(46, 74, t)], leg: { to: [38, 7, 9], foot: 0 }, legL: { to: [-38, 14, 9], foot: -38, pole: [1, -0.6, 0] } }
    case 'bent_over': if (s.legs !== 'hinge') return { hip: [-24, 79], ...both(stood) }
  }
  // Standing
  if (s.legs === 'squat') { const d = 1 - t; return { hip: [lerp(3, -19, d), lerp(88, 47, d)], lean: lerp(3, 32, d), ...both({ to: [0, 7, 16] }) } }
  if (s.legs === 'lunge') return legsAt({ ...s, base: 'split' }, t)
  if (s.legs === 'hinge') { const d = 1 - t; return { hip: [lerp(0, -23, d), lerp(88, 80, d)], lean: lerp(2, 72, d), ...both(stood) } }
  if (s.legs === 'calf_raise') return { hip: [2, 88 + 9 * t], ...both({ to: [5 * t, 7 + 9 * t, 12], foot: -36 * t }) }
  if (s.legs === 'kickback') return { hip: [0, 88.5], lean: 14, leg: free(lerp(4, -34, t), 14), legL: { to: [0, 7, 9] } }
  if (s.legs === 'leg_out') return { hip: [0, 88.5], leg: free(2, 3, lerp(3, 36, t)), legL: { to: [0, 7, 9] } }
  if (s.legs === 'leg_curl') return { hip: [0, 88.5], lean: 8, leg: free(2, lerp(8, 100, t)), legL: { to: [0, 7, 9] } }
  if (s.legs === 'knee_raise' || s.legs === 'leg_raise') return { hip: [0, 88.5], leg: free(lerp(3, 88, t), s.legs === 'knee_raise' ? lerp(5, 88, t) : 6), legL: { to: [0, 7, 9] } }
  return { hip: [s.base === 'stand' ? 0 : -2, 88.5], ...both(stood) }
}

/** t is 0 at the start of a rep, whichever way it goes first. */
function poseAt(s: FigureSpec, t: number): Pose {
  if (s.arms === 'pull_up') return FIGURES.pull_up!.at(t, 1)
  if (s.base === 'push_up') return FIGURES[s.arms === 'press_front' ? 'push_up' : 'plank']!.at(t, 1)
  if (s.base === 'hang') return FIGURES[s.legs === 'leg_raise' ? 'leg_raise' : 'knee_raise']!.at(t, 1)
  const legsMove = s.legs !== 'still', down = downFirst(s), work = down ? 1 - t : t
  const { lean: own, ...legs } = legsAt(s, legsMove ? work : 1)
  let lean = own ?? LEAN[s.base], curl = 0
  if (s.trunk === 'crunch') { const flat = lean < -60; lean = flat ? lerp(lean, lean + 26, work) : lerp(8, 34, work); curl = lerp(3, flat ? 44 : 56, work) }
  const swing = s.trunk === 'twist' ? lerp(-38, 38, work) : 0
  if (swing && s.base === 'floor') lean = -34
  // Arms that only hold something keep still, the others work together with the legs.
  const arm = armAt(s.arms, work, lean, s.base === 'floor'), other = s.one_side && !legsMove ? armAt(HOLDS.has(s.arms) ? s.arms : 'hips', 0, lean) : arm
  return { ...legs, lean, curl, twist: swing, neck: lean < -60 ? 0 : -Math.max(0, lean) * 0.25, arm, armL: other }
}
/** Arms that only hold something */
export const HOLDS = new Set<FigureSpec['arms']>(['hang', 'hips', 'at_chest', 'on_back', 'overhead', 'behind_head'])
const downFirst = (s: FigureSpec) => DOWN_FIRST.arms.includes(s.arms) || DOWN_FIRST.legs.includes(s.legs)

const Z: V = [0, 0, 1]
const middle = (b: Body): V => mul(add(b.r.grip, b.l.grip), 0.5)
const posts = (x: number, top: number, d: number): Part[] => [-1, 1].map((s) => rod([x, 1, s * d], [x, top, s * d], 1.8, 'steel', { bias: -6 }))
const LEG_WORK = new Set<FigureSpec['legs']>(['kickback', 'leg_out', 'leg_curl', 'leg_extension', 'leg_raise', 'knee_raise'])

function gear(s: FigureSpec, b: Body): Part[] {
  const out: Part[] = [], mid = s.one_side ? b.r.grip : middle(b)
  if (s.base === 'sit') out.push(box([0, 37, 0], [44, 6, 34], 0, 'pad', { bias: -8 }), ...posts(-8, 35, 10), ...posts(14, 35, 10))
  if (s.base === 'incline') out.push(box([6, 37, 0], [34, 6, 30], 0, 'pad', { bias: -10 }), box(go([0, 50, 0], [[-0.766, 0.643, 0], 33], [[-0.643, -0.766, 0], 14]), [6, 80, 30], 50, 'pad', { bias: -10 }), ...posts(12, 35, 10), ...posts(-42, 58, 8))
  if (s.base === 'lie_back') out.push(box([-26, 39, 0], [112, 6, 28], 0, 'pad', { bias: -10 }), ...posts(-70, 37, 10), ...posts(18, 37, 10))
  if (s.base === 'lie_front') out.push(box([12, 48, 0], [96, 7, 34], 0, 'pad', { bias: -12 }), ...posts(-24, 45, 12), ...posts(48, 45, 12))
  if (s.base === 'hang' || s.arms === 'pull_up') out.push(rod(go(middle(b), [Z, -56]), go(middle(b), [Z, 56]), 1.9, 'dark'))
  if (s.base === 'push_up' || s.base === 'hang' || s.arms === 'pull_up') return out
  if (s.gear === 'dumbbells') for (const h of s.one_side && !HOLDS.has(s.arms) ? [b.r] : [b.r, b.l]) out.push(...dumbbell(h.grip, ['hang', 'row', 'raise_side', 'rear_fly', 'triceps_kickback'].includes(s.arms) ? h.n : Z))
  if (s.gear === 'one_dumbbell') out.push(...dumbbell(mid, s.arms === 'at_chest' ? [0, 1, 0] : Z))
  if (s.gear === 'barbell') out.push(...barbell(s.legs === 'bridge' ? go(b.hip, [b.lowFront, 13]) : s.arms === 'on_back' ? go(b.neck, [b.front, -9], [b.up, -4]) : middle(b), 17, 58))
  if (s.gear.startsWith('cable')) {
    const low = s.gear === 'cable_low', high = s.gear === 'cable_high', legs = LEG_WORK.has(s.legs) && HOLDS.has(s.arms), at = legs ? b.legR.ankle : mid
    // For an exercise that turns its back to the machine, the cable comes from behind.
    const side = ['press_front', 'fly', 'overhead_extension', 'raise_front'].includes(s.arms) || s.legs === 'hinge' || s.base === 'lie_front' ? -1 : 1
    const from: V = s.legs === 'leg_out' && legs ? [0, 12, -88] : [side * (low ? 78 : high ? 60 : 96), low ? 12 : high ? 206 : s.base === 'sit' ? 78 : 122, 0]
    out.push(rod([from[0] + side * 5, 0, from[2]], [from[0] + side * 5, 212, from[2]], 3.2, 'steel', { bias: -8, loose: true }), rod(from, [from[0] + side * 4, from[1], from[2]], 3.6, 'dark', { loose: true }), cable(from, at))
    if (!legs) out.push(rod(go(at, [Z, s.one_side ? -7 : -26]), go(at, [Z, s.one_side ? 7 : 26]), 1.5, 'steel', { bias: 4 }))
  }
  return out
}

/** Choices that cannot go together are put right, so the drawing is always possible. */
export function tidy(spec: FigureSpec): FigureSpec {
  const s = { ...spec }
  if (s.legs === 'lunge') s.base = 'split'
  if (s.legs === 'squat' || s.legs === 'calf_raise' || s.legs === 'kickback' || s.legs === 'leg_out') s.base = 'stand'
  if (s.legs === 'hinge') s.base = 'stand'
  if (s.legs === 'bridge') s.base = 'floor'
  if (s.legs === 'leg_extension') s.base = 'sit'
  if (s.arms === 'skull_crusher' || s.arms === 'pullover') s.base = s.base === 'floor' ? 'floor' : 'lie_back'
  if (s.arms === 'triceps_kickback') s.base = 'bent_over'
  if (s.arms === 'pull_up') s.base = 'hang'
  if (s.arms === 'row' && s.base === 'stand' && !s.gear.startsWith('cable')) s.base = 'bent_over'
  if ((s.base === 'lie_back' || s.base === 'floor') && s.arms === 'press_up') s.arms = 'press_front'
  if (s.arms === 'curl' && (s.base === 'lie_back' || s.base === 'floor')) s.base = 'incline'
  if (s.base === 'hang' && s.arms !== 'pull_up' && s.legs === 'still') s.legs = 'knee_raise'
  // Weights in the hands cannot rest on the hips.
  if (s.arms === 'hips' && (s.gear === 'dumbbells' || s.gear === 'one_dumbbell')) s.arms = 'hang'
  if (s.arms === 'hang' && s.gear === 'one_dumbbell' && s.legs === 'squat') s.arms = 'at_chest'
  if (s.arms === 'hang' && sin(LEAN[s.base]) < -0.7) s.arms = 'at_chest'
  return s
}

/** Which part of the legs or back to colour. */
function region(s: FigureSpec, muscle: Muscle): Pick<Fig, 'legs' | 'back'> {
  if (muscle === 'back') return { back: s.arms === 'row' || s.arms === 'rear_fly' || s.arms === 'face_pull' || s.arms === 'upright_row' ? ['mid', 'lats'] : s.legs === 'hinge' ? ['low'] : ['lats'] }
  const legs = { still: ['quads'], squat: ['quads', 'glutes'], lunge: ['quads', 'glutes'], hinge: ['hams', 'glutes'], calf_raise: ['calves'], bridge: ['glutes'], leg_raise: ['quads'], knee_raise: ['quads'], leg_curl: ['hams'], leg_extension: ['quads'], kickback: ['glutes'], leg_out: ['glutes'] } as const
  return { legs: [...legs[s.legs]], ...(s.legs === 'hinge' ? { back: ['low'] } : { back: ['mid'] }) }
}

export function buildFigure(spec: FigureSpec, muscle: Muscle): Fig {
  const s = tidy(spec), legs = s.legs !== 'still' && HOLDS.has(s.arms)
  return {
    ...region(s, muscle), view: VIEW[s.view], cues: [s.go, s.back], ...(downFirst(s) || s.base === 'push_up' ? { lower: true as const } : {}),
    at: (t) => poseAt(s, t), gear: (body) => gear(s, body),
    trace: (body) => (legs ? (LEG_WORK.has(s.legs) ? body.legR.ankle : body.hip) : s.trunk === 'crunch' ? body.neck : s.arms === 'pull_up' || s.base === 'push_up' ? body.chest : body.r.grip),
  }
}
