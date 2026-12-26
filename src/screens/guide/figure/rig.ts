/** A simple 3D body with fixed bone lengths, in cm. x is forwards, y is up, z is the person's right. */
export type V = [number, number, number]

export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const len = (a: V) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: V): V => { const l = len(a); return l < 1e-6 ? [0, 0, 0] : mul(a, 1 / l) }
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** p plus any number of [direction, distance] steps */
export const go = (p: V, ...steps: [V, number][]): V => steps.reduce<V>((q, [d, k]) => add(q, mul(d, k)), p)
export const sin = (deg: number) => Math.sin((deg * Math.PI) / 180)
export const cos = (deg: number) => Math.cos((deg * Math.PI) / 180)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export const BONE = { low: 22, high: 30, upperArm: 29, forearm: 25, hand: 8, thigh: 42, shin: 41, shoulder: 18, hip: 9 }
export const ARM = BONE.upperArm + BONE.forearm + BONE.hand
export const TORSO = BONE.low + BONE.high

/** Either a place for the hand to be, or joint angles. Angles are in the world: 0 hangs down, 90 points forwards, 180 up. */
export type Arm =
  | { to: V; pole: V; /** measured from the middle of the shoulders, along the chest */ rel?: true }
  | { up: [forward: number, out: number]; bend: number; /** 90 bends the elbow inwards, not forwards */ roll?: number; wrist?: number }
export type Leg = ({ to: V; pole?: V } | { up: [forward: number, out: number]; bend: number }) & { /** Direction of the toes, 0 is flat and forwards */ foot?: number }

export interface Pose {
  hip: [number, number]
  /** Lower body to waist, degrees from upright. Positive leans forwards, minus 90 lies on the back. */
  lean: number
  /** Extra bend of the upper back */
  curl?: number
  twist?: number
  neck?: number
  arm: Arm
  armL?: Arm
  leg: Leg
  legL?: Leg
}

export interface ArmJoints { sh: V; el: V; wr: V; grip: V; /** biceps side */ a: V; /** forearm direction */ f: V; /** hand direction */ h: V; /** across the hand, in the bending plane */ n: V; miss: number }
export interface LegJoints { hip: V; knee: V; ankle: V; heel: V; ball: V; toe: V; /** thigh front */ a: V; /** towards the other leg */ m: V; sole: V; miss: number }
export interface Body { hip: V; waist: V; chest: V; neck: V; head: V; lowUp: V; lowFront: V; up: V; front: V; side: V; r: ArmJoints; l: ArmJoints; legR: LegJoints; legL: LegJoints }

/** Middle joint of a two bone chain. `pole` says which way it points. */
function joint(from: V, to: V, l1: number, l2: number, pole: V) {
  const d = sub(to, from), full = len(d), reach = Math.min(Math.max(full, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01)
  const dir = unit(d)
  const side = unit(sub(pole, mul(dir, dot(pole, dir))))
  const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  return { mid: go(from, [dir, along], [side, off]), end: go(from, [dir, reach]), side, miss: Math.abs(full - reach) }
}

const direct = ([f, o]: [number, number], s: number): V => [sin(f) * cos(o), -cos(f) * cos(o), s * sin(o)]

function solveArm(arm: Arm, sh: V, s: number, b: { mid: V; up: V; front: V; side: V }): ArmJoints {
  if ('to' in arm) {
    const place = (v: V): V => arm.rel ? go([0, 0, 0], [b.front, v[0]], [b.up, v[1]], [b.side, v[2] * s]) : [v[0], v[1], v[2] * s]
    const to = arm.rel ? add(b.mid, place(arm.to)) : place(arm.to)
    const k = joint(sh, to, BONE.upperArm, BONE.forearm + BONE.hand, place(arm.pole))
    const f = unit(sub(k.end, k.mid))
    const a = mul(k.side, -1), n = unit(sub(a, mul(f, dot(a, f))))
    return { sh, el: k.mid, wr: go(k.mid, [f, BONE.forearm]), grip: k.end, a, f, h: f, n, miss: k.miss }
  }
  const u = direct(arm.up, s), fwd: V = [cos(arm.up[0]), sin(arm.up[0]), 0], roll = arm.roll ?? 0
  const a = go([0, 0, 0], [fwd, cos(roll)], [cross(u, fwd), -s * sin(roll)])
  const at = (deg: number): V => go([0, 0, 0], [u, cos(deg)], [a, sin(deg)])
  const f = at(arm.bend), h = at(arm.bend + (arm.wrist ?? 0)), n = at(arm.bend + (arm.wrist ?? 0) + 90)
  const el = go(sh, [u, BONE.upperArm]), wr = go(el, [f, BONE.forearm])
  return { sh, el, wr, grip: go(wr, [h, BONE.hand]), a, f, h, n, miss: 0 }
}

function solveLeg(leg: Leg, hip: V, s: number): LegJoints {
  let knee: V, ankle: V, a: V, miss = 0
  if ('to' in leg) {
    const p = leg.pole ?? [1, 0.2, 0.15]
    const k = joint(hip, [leg.to[0], leg.to[1], leg.to[2] * s], BONE.thigh, BONE.shin, [p[0], p[1], p[2] * s])
    knee = k.mid; ankle = k.end; a = k.side; miss = k.miss
  } else {
    const u = direct(leg.up, s)
    a = [cos(leg.up[0]), sin(leg.up[0]), 0]
    knee = go(hip, [u, BONE.thigh])
    ankle = go(knee, [u, BONE.shin * cos(leg.bend)], [a, -BONE.shin * sin(leg.bend)])
  }
  const shin = sub(ankle, knee)
  const foot = leg.foot ?? ('to' in leg ? 0 : (Math.atan2(shin[1], shin[0]) * 180) / Math.PI + 90)
  const toes: V = [cos(foot), sin(foot), 0], sole: V = [sin(foot), -cos(foot), 0]
  const m = mul(unit(cross(unit(sub(knee, hip)), a)), -s)
  return { hip, knee, ankle, heel: go(ankle, [toes, -4], [sole, 3.5]), ball: go(ankle, [toes, 12], [sole, 4]), toe: go(ankle, [toes, 17], [sole, 4.5]), a, m, sole, miss }
}

/** Where the ankle is when the ball of the foot stays on one spot and the heel moves. */
export const ankleOver = (ball: [number, number], foot: number): V => [ball[0] - 12 * cos(foot) - 4 * sin(foot), ball[1] - 12 * sin(foot) + 4 * cos(foot), 0]
/** Middle of the shoulders and the chest direction, without solving the limbs. */
export function torso(p: Pick<Pose, 'hip' | 'lean' | 'curl'>) {
  const lowUp: V = [sin(p.lean), cos(p.lean), 0], lowFront: V = [cos(p.lean), -sin(p.lean), 0]
  const l = p.lean + (p.curl ?? 0), up: V = [sin(l), cos(l), 0], front: V = [cos(l), -sin(l), 0]
  const hip: V = [p.hip[0], p.hip[1], 0], waist = go(hip, [lowUp, BONE.low])
  return { hip, waist, mid: go(waist, [up, BONE.high]), lowUp, lowFront, up, front }
}

export function solve(p: Pose): Body {
  const b = torso(p), tw = p.twist ?? 0
  const side0: V = [0, 0, 1]
  const front = go([0, 0, 0], [b.front, cos(tw)], [side0, sin(tw)]), side = go([0, 0, 0], [side0, cos(tw)], [b.front, -sin(tw)])
  const at = (s: number) => go(b.mid, [side, s * BONE.shoulder])
  const frame = { mid: b.mid, up: b.up, front, side }
  const nk = p.lean + (p.curl ?? 0) + (p.neck ?? 0), headUp: V = [sin(nk), cos(nk), 0]
  const neck = go(b.mid, [b.up, 3])
  return {
    ...b, front, side, chest: go(b.waist, [b.up, 20]), neck, head: go(neck, [headUp, 17], [front, 1.5]),
    r: solveArm(p.arm, at(1), 1, frame), l: solveArm(p.armL ?? p.arm, at(-1), -1, frame),
    legR: solveLeg(p.leg, go(b.hip, [side0, BONE.hip]), 1), legL: solveLeg(p.legL ?? p.leg, go(b.hip, [side0, -BONE.hip]), -1),
  }
}
