import { barbell, box, cable, type Camera, dumbbell, type Part, type Region, rod } from './draw'
import { add, ankleOver, type Arm, ARM, type Body, cos, go, type Leg, lerp, mul, type Pose, sin, solve, torso, type V } from './rig'

export interface Fig {
  view: Camera
  /** t goes from 0 (start) to 1 (end of the effort). side flips for exercises that change sides. */
  at: (t: number, side: 1 | -1) => Pose
  gear?: (b: Body, t: number) => Part[]
  /** Which part of the legs or back is worked, main muscles first */
  legs?: Region[]
  back?: Region[]
  /** Words for the way there and the way back */
  cues: [string, string]
  /** The way there is the slow, lowering part */
  lower?: true
  alternate?: true
  hold?: true
  note?: string
  /** The point whose path is drawn. The right hand if left out. */
  trace?: (b: Body) => V
  /** Close up around a point */
  zoom?: { at: V; size: number }
}

const FEET: Leg = { to: [0, 7, 12] }
const foot = (x: number, z = 12, deg = 0): Leg => ({ to: [x, 7, z], foot: deg })
const SEAT: Leg = foot(43, 13)
const stand = (o: Partial<Pose> & Pick<Pose, 'arm'>): Pose => ({ hip: [0, 89], lean: 2, leg: FEET, ...o })
const sit = (o: Partial<Pose> & Pick<Pose, 'arm'>): Pose => ({ hip: [0, 50], lean: -5, leg: SEAT, ...o })
const curlArm = (f: number, a: number, b: number, t: number, o = 3): Arm => ({ up: [f, o], bend: lerp(a, b, t) })
const mid = (b: Body): V => mul(add(b.r.grip, b.l.grip), 0.5)
const ankleMid = (b: Body): V => mul(add(b.legR.ankle, b.legL.ankle), 0.5)
const knee = (b: Body) => b.legR.knee
const hip = (b: Body) => b.hip
const each = (b: Body, f: (a: Body['r'], s: 1 | -1) => Part[]) => [...f(b.r, 1), ...f(b.l, -1)]
const eachLeg = (b: Body, f: (a: Body['legR'], s: 1 | -1) => Part[]) => [...f(b.legR, 1), ...f(b.legL, -1)]
const Z: V = [0, 0, 1], X: V = [1, 0, 0]
const grips = (b: Body, n: (a: Body['r']) => V) => each(b, (a) => dumbbell(a.grip, n(a)))
const legsOf = (x: number, top: number, d: number): Part[] => [-1, 1].map((s) => rod([x, 1, s * d], [x, top, s * d], 1.8, 'steel', { bias: -6 }))
/** Seat with a back pad that follows the back */
const chair = (lean = -5, h = 50, high = 62): Part[] => {
  const top = h - 12, back: V = [sin(lean), cos(lean), 0], behind: V = [-cos(lean), sin(lean), 0]
  return [box([4, top, 0], [40, 6, 34], 0, 'pad', { bias: -8 }), box(go([0, h, 0], [back, high / 2 - 2], [behind, 14]), [6, high, 30], -lean, 'pad', { bias: -8 }), ...legsOf(-6, top, 10), ...legsOf(16, top, 10)]
}
const flat = (x: number, w: number, y = 42): Part[] => [box([x, y - 3, 0], [w, 6, 28], 0, 'pad', { bias: -10 }), ...legsOf(x - w / 2 + 10, y - 5, 10), ...legsOf(x + w / 2 - 10, y - 5, 10)]
const tower = (x: number, y: number, z = 0, h = 212): Part[] => [rod([x + 5, 0, z], [x + 5, h, z], 3.2, 'steel', { bias: -8, loose: true }), rod([x, y, z], [x + 4, y, z], 3.6, 'dark', { loose: true })]
/** Upright rails for a guided bar */
const rails = (x: number): Part[] => [rod([x, 0, -72], [x, 220, -72], 2, 'steel', { bias: -40, loose: true }), rod([x, 0, 72], [x, 220, 72], 2, 'steel', { fade: 0.35, loose: true })]
const barOnBack = (b: Body): V => go(b.neck, [b.front, -9], [b.up, -4])
const shoulderY = (p: Pick<Pose, 'hip' | 'lean' | 'curl'>) => torso(p).mid
/** Arms hanging straight down to a bar at x */
const hang = (sh: V, x: number, z = 22): V => { const l = ARM - 0.6; return [x, sh[1] - Math.sqrt(l * l - (sh[0] - x) ** 2 - (z - 18) ** 2), z] }
const rope = (b: Body, from: V, out = 14): Part[] => { const m = mid(b), d = add(from, mul(m, -1)), l = Math.hypot(...d), k = go(m, [mul(d, 1 / l), out]); return [cable(from, k), ...each(b, (a) => [rod(k, a.grip, 1.1, 'dark', { bias: 6 })])] }
const straightBar = (b: Body, over: number, n: V = Z): Part[] => [rod(go(b.l.grip, [n, -over]), go(b.r.grip, [n, over]), 1.5, 'steel', { bias: 4 })]

/** Standing under a bar that stays above one spot */
function squat(barX: number, feet: Leg, a: { y: number; lean: number }, b: { y: number; lean: number }) {
  return (t: number): Pose => {
    const lean = lerp(a.lean, b.lean, t), y = lerp(a.y, b.y, t), x = barX - 55 * sin(lean) + 9 * cos(lean), s = 55, up = y + (s - 4) * cos(lean) + 9 * sin(lean)
    return { hip: [x, y], lean, neck: -lean * 0.6, leg: feet, arm: { to: [barX - 1, up + 1, 34], pole: [-0.7, -1, 0.1] } }
  }
}
/** Straight body from the toes, like a push up or a plank */
function board(angle: number, ankle: [number, number]): Pick<Pose, 'hip' | 'lean' | 'leg' | 'neck'> {
  return { hip: [ankle[0] + 82.6 * cos(angle), ankle[1] + 82.6 * sin(angle)], lean: 90 - angle, neck: -8, leg: { to: [ankle[0], ankle[1], 8], foot: -78, pole: [0, -1, 0] } }
}
/** Hanging still from a bar while the hips curl up */
function hanging(shoulder: [number, number], tuck: number): Pick<Pose, 'hip' | 'lean' | 'curl'> {
  const up = 4, low = up - tuck
  return { hip: [shoulder[0] - 30 * sin(up) - 22 * sin(low), shoulder[1] - 30 * cos(up) - 22 * cos(low)], lean: low, curl: tuck }
}
const pushdown = (z: number, gear: (b: Body) => Part[], note?: string): Fig => ({
  view: { yaw: -14, pitch: 8 }, cues: ['Push down', 'Rise slowly'], ...(note ? { note } : {}),
  at: (t) => stand({ hip: [-3, 88.5], lean: 9, neck: -4, arm: { up: [4, z], bend: lerp(112, 6, t) } }),
  gear: (b) => [...tower(48, 206), ...gear(b)],
})
const CROSSED: Arm = { to: [14, -13, -9], pole: [0.1, -1, 0.7], rel: true }
const LEVER = { bias: -3 }

export const FIGURES: Record<string, Fig> = {
  // Legs
  calf_raise: {
    view: { yaw: -28, pitch: 10 }, legs: ['calves'], cues: ['Push up high', 'Lower slowly'], trace: (b) => b.legR.heel,
    at: (t) => {
      const deg = lerp(20, -34, t), a = ankleOver([54, 15], deg), p = sit({ hip: [0, 49], lean: 6, arm: { to: [48, 82, 9], pole: [-0.3, -1, 0.4] }, leg: { to: [a[0], a[1], 11], foot: deg, pole: [0.2, 1, 0] } })
      const k = solve(p).legR.knee
      return { ...p, arm: { to: [k[0] + 1, k[1] + 19, 9], pole: [-0.3, -1, 0.4] } }
    },
    gear: (b) => { const k = knee(b); return [box([-2, 37, 0], [36, 6, 32], 0, 'pad', { bias: -8 }), ...legsOf(-8, 35, 10), box([60, 6, 0], [16, 10, 44], 0, 'steel', { bias: -8 }), box([k[0] - 2, k[1] + 9.5, 0], [15, 7, 40], 0, 'pad', { bias: 8 }), rod([k[0] - 2, k[1] + 12, 0], [k[0] + 1, k[1] + 20, 0], 2, 'steel', LEVER), rod([k[0] + 1, k[1] + 20, -14], [k[0] + 1, k[1] + 20, 14], 1.6), rod([k[0] + 4, k[1] + 12, 0], [92, 44, 0], 2.2, 'steel', LEVER), rod([92, 0, 0], [92, 44, 0], 2.6, 'steel', LEVER)] },
  },
  leg_press: {
    view: { yaw: 24, pitch: 10 }, legs: ['quads', 'glutes'], cues: ['Lower slowly', 'Push'], lower: true, trace: (b) => b.legR.ankle,
    at: (t) => { const d = lerp(80, 43, t); return { hip: [0, 34], lean: -48, neck: 14, arm: { to: [7, 27, 27], pole: [-0.6, -0.6, 0.6] }, leg: { to: [4 + d * 0.707, 34 + d * 0.707, 14], foot: 135, pole: [-0.7, 0.7, 0.25] } } },
    gear: (b) => { const a = ankleMid(b), n: V = [0.707, 0.707, 0]; return [box([-28, 45, 0], [70, 7, 34], -42, 'pad', { bias: -10 }), box([1, 20, 0], [30, 7, 36], 10, 'pad', { bias: -10 }), ...legsOf(-34, 46, 12), box(go(a, [n, 7]), [5, 46, 56], 45, 'steel', { bias: -3 }), ...[-1, 1].map((s) => rod([22, 24, s * 32], [92, 94, s * 32], 1.8, 'steel', { bias: s > 0 ? 0 : -10, fade: s > 0 ? 0.45 : 1 })), ...[-1, 1].map((s): Part => ({ k: 'disc', at: go(a, [n, 16], [Z, s * 34]), n: Z, r: 15, c: 'dark', fade: s > 0 ? 0.6 : 1 })), rod([7, 27, 21], [7, 27, 33], 1.6), rod([7, 27, -21], [7, 27, -33], 1.6)] },
  },
  leg_extension: {
    view: { yaw: 24, pitch: 10 }, legs: ['quads'], cues: ['Straighten', 'Lower slowly'], trace: (b) => b.legR.ankle,
    at: (t) => ({ hip: [0, 58], lean: -14, arm: { to: [3, 48, 25], pole: [-1, -0.2, 0.5] }, leg: { up: [88, 3], bend: lerp(98, 6, t) } }),
    gear: (b) => { const g = b.legR, m = ankleMid(b), sh = mul(go(g.ankle, [g.knee, -1]), 1 / 41), front: V = [-sh[1], sh[0], 0], p = go(m, [front, 7.5], [sh, -5]); const kn: V = [g.knee[0], g.knee[1], 0]; return [...chair(-14, 58, 58), box([18, 46, 0], [36, 6, 34], 0, 'pad', { bias: -8 }), rod(go(p, [Z, -18]), go(p, [Z, 18]), 4.6, 'pad', { bias: 2 }), rod(go(kn, [Z, -22]), go(m, [Z, -22]), 2, 'steel', LEVER), rod([3, 48, 21], [3, 48, 30], 1.6), rod([3, 48, -21], [3, 48, -30], 1.6)] },
  },
  leg_curl: {
    view: { yaw: 20, pitch: 12 }, legs: ['hams'], cues: ['Curl up', 'Lower slowly'], trace: (b) => b.legR.ankle,
    at: (t) => ({ hip: [0, 62], lean: 88, neck: -14, arm: { to: [62, 40, 17], pole: [-0.6, -0.2, 1] }, leg: { up: [-88, 3], bend: lerp(6, 112, t) } }),
    gear: (b) => { const g = b.legR, m = ankleMid(b), sh = mul(go(g.ankle, [g.knee, -1]), 1 / 41), back: V = [sh[1], -sh[0], 0], p = go(m, [back, 7.5], [sh, -3]), kn: V = [g.knee[0], g.knee[1], 0]; return [box([12, 48, 0], [96, 7, 34], 0, 'pad', { bias: -12 }), ...legsOf(-24, 45, 12), ...legsOf(48, 45, 12), rod(go(p, [Z, -17]), go(p, [Z, 17]), 4.4, 'pad', { bias: 1 }), rod(go(kn, [Z, -22]), go(m, [Z, -22]), 2, 'steel', LEVER), rod([62, 40, -21], [62, 40, 21], 1.6, 'steel', { bias: -4 })] },
  },
  smith_squat: {
    view: { yaw: 32, pitch: 8 }, legs: ['quads', 'glutes'], cues: ['Sit down', 'Stand up'], lower: true, trace: barOnBack,
    at: squat(0, foot(12, 16), { y: 87, lean: 3 }, { y: 47, lean: 20 }),
    gear: (b) => { const p = barOnBack(b); return [...rails(p[0]), ...barbell(p)] },
  },
  back_squat: {
    view: { yaw: 32, pitch: 8 }, legs: ['quads', 'glutes'], cues: ['Sit down', 'Stand up'], lower: true, trace: barOnBack,
    at: squat(5, foot(0, 16), { y: 87, lean: 6 }, { y: 47, lean: 36 }),
    gear: (b) => [rod([44, 0, -52], [44, 178, -52], 2.4, 'steel', { bias: -30 }), ...[-52, 52].flatMap((z) => [rod([44, 76, z], [-28, 76, z], 1.7, 'steel', { bias: z > 0 ? 0 : -20, fade: z > 0 ? 0.45 : 1 })]), ...barbell(barOnBack(b))],
  },
  hack_squat: {
    view: { yaw: 26, pitch: 8 }, legs: ['quads'], cues: ['Lower slowly', 'Push'], lower: true, trace: hip,
    at: (t) => { const s = lerp(0, 40, t), h: [number, number] = [-14 + s * 0.5, 86 - s * 0.866], m = shoulderY({ hip: h, lean: -30 }); return { hip: h, lean: -30, neck: 10, arm: { to: [m[0] + 17, m[1] - 2, 21], pole: [0.2, -1, 0.5] }, leg: { to: [24, 17, 14], foot: 18, pole: [1, 0.4, 0.15] } } },
    gear: (b) => { const up: V = [-0.5, 0.866, 0], be: V = [-0.866, -0.5, 0]; return [box(go(b.hip, [up, 28], [be, 14]), [7, 74, 34], 30, 'pad', { bias: -10 }), ...eachSide((s) => [box(go(b.neck, [Z, s * 14], [up, 6]), [16, 6, 9], 30, 'pad', { bias: 1 }), rod(go(b.r.grip, [Z, -b.r.grip[2] + s * 21], [up, -6]), go(b.r.grip, [Z, -b.r.grip[2] + s * 21], [up, 7]), 1.6)]), rod([-86, 176, -26], [12, 6, -26], 2, 'steel', { bias: -20, loose: true }), rod([-86, 176, 26], [12, 6, 26], 2, 'steel', { fade: 0.4, bias: -4, loose: true }), box([31, 7, 0], [38, 5, 52], 18, 'steel', { bias: -10 })] },
  },
  romanian_deadlift: {
    view: { yaw: -32, pitch: 10 }, legs: ['hams', 'glutes'], back: ['low'], cues: ['Hips back', 'Stand tall'], lower: true, trace: mid,
    at: (t) => { const p = { hip: [lerp(0, -23, t), lerp(88, 80, t)] as [number, number], lean: lerp(2, 74, t) }; return { ...p, neck: lerp(0, -18, t), leg: foot(0, 11), arm: { to: hang(shoulderY(p), lerp(11, 12, t), 23), pole: [-1, 0, 0.4] } } },
    gear: (b) => barbell(mid(b)),
  },
  hip_thrust: {
    view: { yaw: 22, pitch: 10 }, legs: ['glutes'], cues: ['Lift hips', 'Lower slowly'], trace: (b) => go(b.hip, [b.lowFront, 13]),
    at: (t) => { const lean = lerp(-56, -90, t), d = [sin(lean), cos(lean)], f = [cos(lean), -sin(lean)]; const h: [number, number] = [-40 - 40 * d[0]! + 11 * f[0]!, 41 - 40 * d[1]! + 11 * f[1]!]; return { hip: h, lean, neck: 26, leg: { to: [42, 7, 15], foot: 0, pole: [0.3, 1, 0.1] }, arm: { to: [h[0] + 13 * f[0]! + 1, h[1] + 13 * f[1]!, 30], pole: [-0.4, -0.4, 1] } } },
    gear: (b) => [box([-51, 38, 0], [26, 7, 96], 0, 'pad', { bias: -30 }), ...legsOf(-51, 35, 38), ...barbell(go(b.hip, [b.lowFront, 13]), 17, 56), rod(go(b.hip, [b.lowFront, 13], [Z, -14]), go(b.hip, [b.lowFront, 13], [Z, 14]), 3.4, 'pad')],
  },
  hip_adduction: {
    view: { yaw: 90, pitch: 22 }, legs: ['inner'], cues: ['Squeeze in', 'Open slowly'], trace: knee,
    at: (t) => sit({ hip: [0, 52], lean: -12, arm: { to: [6, 46, 27], pole: [-1, 0, 0.6] }, leg: { up: [86, lerp(44, 9, t)], bend: 84 } }),
    gear: (b) => [...chair(-12, 52), ...eachLeg(b, (g, s) => { const p = go(g.knee, [g.m, 8]); return [rod(go(p, [g.a, -4]), go(p, [g.a, 5]), 5.5, 'pad', { bias: 3 }), rod(go(p, [g.a, -8]), [6, 34, s * 9], 1.8, 'steel', { bias: -8 })] }), ...eachSide((s) => [rod([1, 46, s * 26], [12, 46, s * 26], 1.6)])],
  },
  // Chest
  incline_press: {
    view: { yaw: 28, pitch: 12 }, cues: ['Lower slowly', 'Press up'], lower: true, trace: mid,
    at: (t) => ({ hip: [0, 50], lean: -60, neck: 8, leg: foot(42, 20), arm: { to: [-36, lerp(133, 88, t), 33], pole: [0.55, -0.7, 1] } }),
    gear: (b) => [...incline(-60), ...rails(mid(b)[0]), ...barbell(mid(b))],
  },
  bench_press: {
    view: { yaw: 28, pitch: 14 }, cues: ['Lower slowly', 'Press up'], lower: true, trace: mid,
    at: (t) => ({ hip: [0, 53], lean: -90, leg: foot(36, 20), arm: { to: [lerp(-50, -36, t), lerp(110, 67, t), 34], pole: [0.6, -0.7, 1] } }),
    gear: (b) => [...flat(-26, 112), ...[-48, 48].map((z) => rod([-72, 0, z], [-72, 116, z], 2.2, 'steel', { bias: -20, fade: z > 0 ? 0.6 : 1 })), ...barbell(mid(b))],
  },
  incline_db_press: {
    view: { yaw: 34, pitch: 12 }, cues: ['Lower slowly', 'Press up'], lower: true,
    at: (t) => ({ hip: [0, 50], lean: -60, neck: 8, leg: foot(42, 20), arm: { to: [lerp(-40, -33, t), lerp(133, 88, t), lerp(17, 38, t)], pole: [0.55, -0.7, 1] } }),
    gear: (b) => [...incline(-60), ...grips(b, () => Z)],
  },
  chest_fly: {
    view: { yaw: 82, pitch: 16 }, cues: ['Hug together', 'Open slowly'],
    at: (t) => sit({ arm: { up: [84, lerp(86, 14, t)], bend: lerp(22, 32, t), roll: 90 } }),
    gear: (b) => [...chair(-5, 50, 66), rod([-22, 0, 0], [-22, 176, 0], 3.2, 'steel', { bias: -10 }), ...each(b, (a, s) => { const top = go(a.grip, [[0, 1, 0], 9]); return [rod(go(a.grip, [[0, 1, 0], -9]), top, 1.8, 'dark', { bias: 5 }), rod([-20, 172, s * 14], [top[0] * 0.55, 172, top[2]], 1.8, 'steel', { bias: -6 }), rod([top[0] * 0.55, 172, top[2]], top, 1.6, 'steel', { bias: -3, fade: 0.55 })] }), rod([-20, 172, -14], [-20, 172, 14], 2, 'steel', { bias: -8 })],
  },
  cable_fly: {
    view: { yaw: 72, pitch: 10 }, cues: ['Hug together', 'Open slowly'],
    at: (t) => stand({ hip: [2, 87], lean: 8, neck: -4, leg: foot(20, 10), legL: foot(-18, 10), arm: { up: [80, lerp(82, 12, t)], bend: lerp(20, 28, t), roll: 90 } }),
    gear: (b) => each(b, (a, s) => [...sideTower(s, 142), cable([-14, 142, s * 104], a.grip), rod(go(a.grip, [[0, 1, 0], -6]), go(a.grip, [[0, 1, 0], 6]), 1.7, 'dark', { bias: 5 })]),
  },
  chest_press_machine: {
    view: { yaw: 34, pitch: 12 }, cues: ['Press', 'Return slowly'],
    at: (t) => sit({ arm: { to: [lerp(15, 54, t), 90, lerp(27, 21, t)], pole: [-0.5, -0.45, 1] } }),
    gear: (b) => [...chair(-5, 50, 66), ...each(b, (a, s) => [rod(go(a.grip, [Z, -5]), go(a.grip, [Z, 5]), 1.8, 'dark', { bias: 5 }), rod(go(a.grip, [Z, s * 6]), [a.grip[0] * 0.8 - 8, 30, s * 32], 1.9, 'steel', { bias: -2, fade: s > 0 ? 0.6 : 1 }), rod([a.grip[0] * 0.8 - 8, 30, s * 32], [-20, 24, s * 30], 1.9, 'steel', { bias: -4, fade: s > 0 ? 0.6 : 1 })])],
  },
  push_up: {
    view: { yaw: 24, pitch: 14 }, cues: ['Lower slowly', 'Push up'], lower: true, trace: (b) => b.chest,
    at: (t) => ({ ...board(lerp(20, 4.5, t), [-127, 18]), arm: { to: [2, 4, 26], pole: [-1, 0.4, 0.7] } }),
  },
  // Back
  lat_pulldown: {
    view: { yaw: -36, pitch: 8 }, cues: ['Pull down', 'Rise slowly'], trace: mid,
    at: (t) => sit({ lean: lerp(-8, -14, t), arm: { to: [lerp(2, 5, t), lerp(157, 101, t), 38], pole: [-0.35, -1, 0.5] } }),
    gear: (b) => [box([2, 37, 0], [34, 6, 34], 0, 'pad', { bias: -8 }), ...legsOf(2, 35, 0), rod([26, 63, -20], [26, 63, 20], 4.6, 'pad', { bias: 2 }), rod([26, 63, 0], [54, 63, 0], 1.8, 'steel', LEVER), rod([54, 0, 0], [54, 214, 0], 3, 'steel', { bias: -8, loose: true }), rod([54, 212, 0], [4, 212, 0], 2.4, 'steel', { bias: -8, loose: true }), cable([5, 210, 0], mid(b)), rod(go(mid(b), [Z, -48]), go(mid(b), [Z, 48]), 1.6, 'dark', { bias: 3 })],
  },
  cable_row: {
    view: { yaw: -32, pitch: 12 }, back: ['mid', 'lats'], cues: ['Pull in', 'Reach slowly'],
    at: (t) => ({ hip: [0, 42], lean: lerp(9, -3, t), arm: { to: [lerp(64, 19, t), lerp(74, 68, t), 6], pole: [-0.6, -1, 0.3] }, leg: { to: [70, 26, 11], foot: 74, pole: [0, 1, 0] } }),
    gear: (b) => [box([0, 29, 0], [44, 6, 34], 0, 'pad', { bias: -8 }), ...legsOf(-8, 27, 10), box([80, 28, 0], [4, 34, 44], -12, 'steel', { bias: -4 }), rod([14, 14, 0], [106, 14, 0], 2.2, 'steel', { bias: -10 }), rod([110, 0, 0], [110, 120, 0], 3.2, 'steel', { bias: -8, loose: true }), cable([106, 62, 0], go(mid(b), [X, 6])), rod([mid(b)[0], mid(b)[1] - 5, 6], [mid(b)[0], mid(b)[1] + 5, 6], 1.5, 'dark', { bias: 6 }), rod([mid(b)[0], mid(b)[1] - 5, -6], [mid(b)[0], mid(b)[1] + 5, -6], 1.5, 'dark', { bias: 6 })],
  },
  pendlay_row: {
    view: { yaw: 30, pitch: 14 }, back: ['mid', 'lats'], cues: ['Pull fast', 'Back to floor'], trace: mid,
    at: (t) => ({ hip: [-26, 76], lean: 84, neck: -14, leg: foot(2, 11), arm: { to: [lerp(16, 9, t), lerp(22, 62, t), 31], pole: [-0.5, 1, 0.7] } }),
    gear: (b) => barbell(mid(b), 21),
  },
  chest_supported_row: {
    view: { yaw: -30, pitch: 10 }, back: ['mid', 'lats'], cues: ['Pull back', 'Lower slowly'],
    at: (t) => ({ hip: [-14, 74], lean: 46, neck: -12, leg: { to: [-46, 15, 13], foot: 10 }, arm: { to: [lerp(32, 9, t), lerp(49, 79, t), lerp(22, 28, t)], pole: [-1, 0.6, 0.6] } }),
    gear: (b) => [box(go(b.chest, [b.front, 13.5], [b.up, -6]), [7, 46, 28], -46, 'pad', { bias: -6 }), rod([28, 72, 0], [40, 0, 0], 2.6, 'steel', { bias: -8 }), box([-40, 8, 0], [30, 4, 46], 10, 'steel', { bias: -8 }), rod([-52, 4, 0], [64, 4, 0], 2.2, 'steel', { bias: -12 }), ...each(b, (a, s) => [rod(go(a.grip, [Z, -5]), go(a.grip, [Z, 5]), 1.7, 'dark', { bias: 5 }), rod(go(a.grip, [Z, s * 6]), [66, 40, s * 30], 1.8, 'steel', { fade: s > 0 ? 0.6 : 1 })]), rod([66, 40, -30], [66, 40, 30], 2, 'steel', { bias: -6 }), rod([66, 0, 0], [66, 40, 0], 2.4, 'steel', { bias: -6 })],
  },
  straight_arm_pulldown: {
    view: { yaw: -30, pitch: 8 }, cues: ['Sweep down', 'Rise slowly'],
    at: (t) => stand({ hip: [-8, 87], lean: 18, neck: -8, arm: { up: [lerp(122, 6, t), 2], bend: lerp(12, 10, t) } }),
    gear: (b) => [...tower(82, 204), cable([82, 204, 0], mid(b)), ...straightBar(b, 8)],
  },
  pull_up: {
    view: { yaw: -34, pitch: 4 }, cues: ['Pull up', 'Lower slowly'], trace: (b) => b.chest,
    at: (t) => { const lean = lerp(3, -9, t), s = [lerp(4, -4, t), lerp(156, 205, t)] as const; return { hip: [s[0] - 52 * sin(lean), s[1] - 52 * cos(lean)], lean, neck: 2, leg: { up: [lerp(4, 10, t), 2], bend: 48 }, arm: { to: [8, 214, 34], pole: [-0.2, -1, 0.7] } } },
    gear: () => [rod([8, 214, -58], [8, 214, 58], 1.9, 'dark'), rod([8, 0, -58], [8, 216, -58], 2.6, 'steel', { bias: -20, loose: true }), rod([8, 0, 58], [8, 216, 58], 2.6, 'steel', { fade: 0.5, bias: -20, loose: true })],
  },
  back_extension: {
    view: { yaw: -22, pitch: 10 }, back: ['low'], legs: ['glutes', 'hams'], cues: ['Bend down', 'Lift to straight'], lower: true, trace: (b) => b.neck,
    at: (t) => ({ hip: [0, 74], lean: lerp(45, 116, t), curl: 0, leg: { to: [-58, 15.5, 10], foot: -45, pole: [0.7, -0.7, 0] }, arm: CROSSED }),
    gear: () => [box([-3, 55, 0], [26, 7, 34], 45, 'pad', { bias: -8 }), rod([-2, 52, 0], [10, 2, 0], 2.6, 'steel', { bias: -10 }), rod([-60, 25, -20], [-60, 25, 20], 4.4, 'pad', { bias: 2 }), rod([-64, 3, 0], [30, 3, 0], 2.4, 'steel', { bias: -12 }), rod([-60, 25, -20], [-60, 3, -20], 2, 'steel', { bias: -12 }), box([-56, 8, 0], [5, 22, 38], 45, 'steel', { bias: -12 })],
  },
  // Shoulders
  shoulder_press: {
    view: { yaw: 36, pitch: 8 }, cues: ['Press up', 'Lower slowly'],
    at: (t) => sit({ arm: { to: [lerp(8, 2, t), lerp(112, 158, t), lerp(32, 25, t)], pole: [0.4, -1, 0.7] } }),
    gear: (b) => [...chair(-5, 50, 74), ...each(b, (a, s) => [rod(go(a.grip, [Z, -5]), go(a.grip, [Z, 5]), 1.8, 'dark', { bias: 5 }), rod(go(a.grip, [Z, s * 6]), [-34, a.grip[1] * 0.72 + 14, s * 36], 1.9, 'steel', { bias: -8, fade: s > 0 ? 0.6 : 1 })]), rod([-34, 0, -36], [-34, 140, -36], 2.2, 'steel', { bias: -20 }), rod([-34, 0, 36], [-34, 140, 36], 2.2, 'steel', { bias: -20, fade: 0.6 })],
  },
  db_shoulder_press: {
    view: { yaw: 52, pitch: 8 }, cues: ['Press up', 'Lower slowly'],
    at: (t) => sit({ arm: { to: [lerp(8, 1, t), lerp(113, 159, t), lerp(38, 19, t)], pole: [0.4, -1, 0.6] } }),
    gear: (b) => [...chair(-5, 50, 60), ...grips(b, () => Z)],
  },
  lateral_raise: {
    view: { yaw: 64, pitch: 8 }, cues: ['Raise out', 'Lower slowly'],
    at: (t) => stand({ arm: { up: [10, lerp(8, 84, t)], bend: 16 } }),
    gear: (b) => grips(b, (a) => a.n),
  },
  rear_delt_fly: {
    view: { yaw: 52, pitch: 22 }, back: ['mid'], cues: ['Raise out', 'Lower slowly'],
    at: (t) => ({ hip: [-26, 80], lean: 78, neck: -12, leg: foot(0, 11), arm: { up: [2, lerp(4, 82, t)], bend: 16, roll: 90 } }),
    gear: (b) => grips(b, () => X),
  },
  face_pull: {
    view: { yaw: -34, pitch: 5 }, back: ['mid'], cues: ['Pull to face', 'Reach slowly'],
    at: (t) => stand({ lean: -3, leg: foot(6, 10), legL: foot(-8, 10), hip: [0, 88.5], arm: { to: [lerp(56, 18, t), lerp(156, 160, t), lerp(6, 25, t)], pole: [-0.5, -0.1, 1] } }),
    gear: (b, t) => [...tower(118, 160), ...rope(b, [118, 160, 0], lerp(12, 20, t))],
  },
  // Biceps
  incline_db_curl: {
    view: { yaw: 30, pitch: 8 }, cues: ['Curl up', 'Lower slowly'], note: 'Palms facing up',
    at: (t) => ({ hip: [0, 52], lean: -36, neck: 10, leg: SEAT, arm: curlArm(0, 5, 132, t, 5) }),
    gear: (b) => [...chair(-36, 52, 66), ...grips(b, () => Z)],
  },
  preacher_curl: {
    view: { yaw: 28, pitch: 8 }, cues: ['Curl up', 'Lower slowly'], note: 'Palms facing up',
    at: (t) => sit({ hip: [-8, 50], lean: 14, neck: -4, leg: foot(30, 13), arm: curlArm(48, 14, 122, t, 0) }),
    gear: (b) => { const e = mul(add(b.r.el, b.l.el), 0.5); return [box([-8, 37, 0], [32, 6, 34], 0, 'pad', { bias: -8 }), ...legsOf(-8, 35, 10), box([e[0] - 5, e[1] - 6.5, 0], [44, 7, 50], -42, 'pad', { bias: -10 }), rod([e[0] + 2, e[1] - 10, 0], [e[0] + 2, 0, 0], 3, 'steel', { bias: -12 }), ...each(b, (a, s) => [rod(go(a.grip, [Z, -6]), go(a.grip, [Z, 6]), 1.8, 'dark', { bias: 5 }), rod(go(a.grip, [Z, s * 7]), go(a.el, [Z, s * 7]), 1.8, 'steel', { fade: s > 0 ? 0.6 : 1 })])] },
  },
  hammer_curl: {
    view: { yaw: 34, pitch: 8 }, cues: ['Curl up', 'Lower slowly'], note: 'Palms facing each other',
    at: (t) => stand({ arm: curlArm(2, 6, 132, t, 5) }), gear: (b) => grips(b, (a) => a.n),
  },
  barbell_curl: {
    view: { yaw: 32, pitch: 8 }, cues: ['Curl up', 'Lower slowly'], note: 'Palms facing up',
    at: (t) => stand({ arm: curlArm(3, 8, 134, t, 1) }), gear: (b) => barbell(mid(b), 14, 52), trace: mid,
  },
  cable_curl: {
    view: { yaw: 32, pitch: 8 }, cues: ['Curl up', 'Lower slowly'], note: 'Palms facing up',
    at: (t) => stand({ arm: curlArm(3, 14, 128, t, 1) }), gear: (b) => [...tower(74, 12), cable([74, 12, 0], mid(b)), ...straightBar(b, 7)],
  },
  // Triceps
  overhead_extension: {
    view: { yaw: 30, pitch: 8 }, cues: ['Straighten', 'Bend slowly'],
    at: (t) => stand({ hip: [2, 87], lean: 14, neck: -4, leg: foot(20, 10), legL: foot(-16, 10), arm: { up: [lerp(152, 146, t), -6], bend: lerp(112, 8, t) } }),
    gear: (b) => [rod([-83, 0, 0], [-83, 212, 0], 3.2, 'steel', { bias: -8, loose: true }), ...rope(b, [-78, 168, 0], 12)],
  },
  pushdown: pushdown(-5, (b) => rope(b, [48, 206, 0], 16)),
  vbar_pushdown: pushdown(-6, (b) => { const m = go(mid(b), [b.r.h, -1]), top = go(m, [toward(m, [48, 206, 0]), 9]); return [cable([48, 206, 0], top), ...each(b, (a, s) => [rod(top, go(a.grip, [[0, -1, 0], 3], [Z, s * 3]), 1.7, 'dark', { bias: 5 })])] }, 'Palms facing down'),
  reverse_pushdown: pushdown(-1, (b) => [cable([48, 206, 0], mid(b)), ...straightBar(b, 7)], 'Palms facing up'),
  dip_machine: {
    view: { yaw: 32, pitch: 10 }, cues: ['Press down', 'Rise slowly'],
    at: (t) => sit({ hip: [0, 48], lean: 4, leg: foot(41, 13), arm: { to: [lerp(12, 9, t), lerp(62, 41, t), 29], pole: [-1, -0.1, 0.25] } }),
    gear: (b) => [...chair(4, 48, 58), ...each(b, (a, s) => [rod(go(a.grip, [X, -6]), go(a.grip, [X, 7]), 1.8, 'dark', { bias: 5 }), rod(go(a.grip, [X, 7]), [58, a.grip[1] * 0.6 + 14, s * 29], 1.8, 'steel', { fade: s > 0 ? 0.6 : 1 }), rod([58, 0, s * 29], [58, 52, s * 29], 2.2, 'steel', { bias: -4, fade: s > 0 ? 0.6 : 1 })])],
  },
  // Forearms
  wrist_curl: wrist('Palms facing up', ['Curl up', 'Lower slowly'], -52, 48),
  reverse_wrist_curl: wrist('Palms facing down', ['Raise hands', 'Lower slowly'], -58, 36),
  // Abs
  knee_raise: {
    view: { yaw: 38, pitch: 6 }, cues: ['Lift knees', 'Lower slowly'], trace: knee,
    at: (t) => ({ ...hanging([2, 156], lerp(0, 34, t)), leg: { up: [lerp(4, 118, t), 2], bend: lerp(8, 104, t) }, arm: { to: [4, 214, 26], pole: [0.2, -0.2, 1] } }),
    gear: pullBar,
  },
  leg_raise: {
    view: { yaw: 38, pitch: 6 }, cues: ['Lift legs', 'Lower slowly'], trace: (b) => b.legR.ankle,
    at: (t) => ({ ...hanging([2, 156], lerp(0, 24, t)), leg: { up: [lerp(3, 100, t), 2], bend: 7 }, arm: { to: [4, 214, 26], pole: [0.2, -0.2, 1] } }),
    gear: pullBar,
  },
  decline_situp: {
    view: { yaw: 24, pitch: 10 }, cues: ['Curl up', 'Lower slowly'], trace: (b) => b.neck,
    at: (t) => ({ hip: [0, 56], lean: lerp(-106, -30, t), curl: lerp(0, 40, t), neck: lerp(4, 8, t), arm: CROSSED, leg: { to: [51, 41, 10], foot: -14, pole: [0.2, 1, 0] } }),
    gear: () => [box([-27, 37, 0], [92, 7, 32], 16, 'pad', { bias: -12 }), rod([-54, 1, 0], [-54, 28, 0], 2.4, 'steel', { bias: -14 }), rod([14, 1, 0], [14, 46, 0], 2.4, 'steel', { bias: -14 }), rod([14, 46, 0], [48, 30, 0], 2.2, 'steel', { bias: -14 }), rod([53, 51, -20], [53, 51, 20], 4.4, 'pad', { bias: 2 }), rod([48, 30, 0], [53, 51, 0], 2, 'steel', { bias: -14 }), rod([26, 50, -18], [26, 50, 18], 4.6, 'pad', { bias: -10 })],
  },
  plank: {
    view: { yaw: 22, pitch: 12 }, cues: ['Hold still', 'Hold still'], hold: true, note: 'Keep breathing',
    at: () => ({ ...board(8.3, [-127, 18]), arm: { up: [0, 0], bend: 90 } }),
  },
  dead_bug: {
    view: { yaw: 24, pitch: 20 }, cues: ['Lower slowly', 'Return'], alternate: true, note: 'Opposite arm and leg, then change sides',
    trace: (b) => (Math.abs(b.legR.knee[0] - b.legL.knee[0]) < 0.01 || b.legL.knee[0] > b.legR.knee[0] ? b.legL.ankle : b.legR.ankle),
    at: (t, side) => {
      const armA: Arm = { up: [180, 0], bend: 4 }, armB: Arm = { up: [lerp(180, 256, t), 0], bend: 4 }, legA: Leg = { up: [180, 0], bend: 90 }, legB: Leg = { up: [lerp(180, 104, t), 0], bend: lerp(90, 8, t) }
      return { hip: [0, 11], lean: -90, arm: side > 0 ? armB : armA, armL: side > 0 ? armA : armB, leg: side > 0 ? legA : legB, legL: side > 0 ? legB : legA }
    },
  },
  russian_twist: {
    view: { yaw: 68, pitch: 16 }, cues: ['Turn slowly', 'Back to middle'], alternate: true,
    at: (t, side) => ({ hip: [0, 12], lean: -32, twist: 48 * t * side, neck: 8, leg: { to: [50, 8, 9], foot: 12, pole: [0.2, 1, 0.1] }, arm: { to: [36, -17, 3], pole: [0, -1, 0.7], rel: true } }),
  },
  cable_crunch: {
    view: { yaw: 40, pitch: 8 }, cues: ['Curl down', 'Rise slowly'], trace: (b) => b.head,
    at: (t) => ({ hip: [-6, 49], lean: lerp(8, 36, t), curl: lerp(4, 58, t), neck: lerp(2, 14, t), leg: { up: [2, 5], bend: 88, foot: -165 }, arm: { to: [15, 16, 12], pole: [0.8, -1, 0.3], rel: true } }),
    gear: (b) => [...tower(56, 204), ...rope(b, [56, 204, 0], 16)],
  },
}

function eachSide(f: (s: 1 | -1) => Part[]) { return [...f(1), ...f(-1)] }
function toward(a: V, b: V): V { const d = add(b, mul(a, -1)); return mul(d, 1 / Math.hypot(...d)) }
function pullBar(): Part[] { return [rod([4, 214, -52], [4, 214, 52], 1.9, 'dark'), rod([4, 0, -52], [4, 216, -52], 2.6, 'steel', { bias: -20, loose: true }), rod([4, 0, 52], [4, 216, 52], 2.6, 'steel', { fade: 0.5, bias: -20, loose: true })] }
function sideTower(s: number, y: number): Part[] { return [rod([-14, 0, s * 110], [-14, 200, s * 110], 3.2, 'steel', { bias: -10, loose: true }), rod([-14, y, s * 104], [-14, y, s * 110], 3.4, 'dark')] }
function incline(lean: number): Part[] {
  const d: V = [sin(lean), cos(lean), 0], b: V = [-cos(lean), sin(lean), 0]
  return [box([6, 37, 0], [34, 6, 30], 0, 'pad', { bias: -10 }), box(go([0, 50, 0], [d, 33], [b, 14]), [6, 80, 30], -lean, 'pad', { bias: -10 }), ...legsOf(12, 35, 10), rod([-46, 1, 0], go([0, 50, 0], [d, 44], [b, 18]), 2.4, 'steel', { bias: -14 }), rod([-50, 2, 0], [16, 2, 0], 2.2, 'steel', { bias: -14 })]
}
function wrist(note: string, cues: [string, string], from: number, to: number): Fig {
  return {
    view: { yaw: 26, pitch: 14 }, cues, note, zoom: { at: [30, 66, 0], size: 92 },
    at: (t) => ({ hip: [0, 50], lean: 34, neck: -6, leg: foot(38, 14), arm: { up: [-24, 3], bend: 111, wrist: lerp(from, to, t) } }),
    gear: (b) => [...flat(-6, 60, 40), ...grips(b, () => Z)],
  }
}
