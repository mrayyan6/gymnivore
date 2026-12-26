import type { Muscle } from '@/data/types'
import { add, type Body, cos, dot, go, type LegJoints, mul, sin, type V } from './rig'

export type Paint = 'body' | 'far' | 'pad' | 'steel' | 'dark' | 'cable' | Muscle
interface Base { c: Paint; /** Moves it nearer (plus) or further away (minus) when shapes overlap */ bias?: number; /** Does not count for the picture size */ loose?: boolean; fade?: number; /** Paler, for helping muscles */ soft?: boolean }
export type Part = Base & (
  | { k: 'blob'; at: V[]; r: number[] }
  | { k: 'disc'; at: V; n: V; r: number; /** Outline only, so it does not cover the body */ ring?: true }
  | { k: 'line'; at: V[]; w: number }
)
export interface Camera { yaw: number; pitch: number }
export interface Shape { d: string; c: Paint; line?: number; fade: number; soft: boolean; depth: number }

type P2 = [number, number]
const axes = ({ yaw, pitch }: Camera) => ({
  right: [cos(yaw), 0, -sin(yaw)] as V,
  up: [-sin(yaw) * sin(pitch), cos(pitch), -cos(yaw) * sin(pitch)] as V,
  to: [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)] as V,
})
export const project = (p: V, cam: Camera): P2 => { const x = axes(cam); return [dot(p, x.right), -dot(p, x.up)] }

function hull(points: P2[]): P2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: P2[]) => {
    const out: P2[] = []
    for (const q of list) {
      while (out.length > 1) {
        const [ax, ay] = out[out.length - 2]!, [bx, by] = out[out.length - 1]!
        if ((bx - ax) * (q[1] - ay) - (by - ay) * (q[0] - ax) > 0) break
        out.pop()
      }
      out.push(q)
    }
    return out.slice(0, -1)
  }
  return [...half(p), ...half(p.reverse())]
}
const N = 22
const RING = Array.from({ length: N }, (_, i): P2 => [Math.cos((i / N) * 2 * Math.PI), Math.sin((i / N) * 2 * Math.PI)])
const path = (pts: P2[]) => `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`

export function toShape(part: Part, cam: Camera): { shape: Shape; points: P2[] } {
  const x = axes(cam)
  const flat = (p: V): P2 => [dot(p, x.right), -dot(p, x.up)]
  const base = { c: part.c, fade: part.fade ?? 1, soft: part.soft ?? false }
  if (part.k === 'disc') {
    const across = Math.abs(part.n[1]) > 0.9 ? ([1, 0, 0] as V) : ([0, 1, 0] as V)
    const k = dot(across, part.n), e1 = go(across, [part.n, -k]), l = Math.hypot(...e1), u = mul(e1, 1 / l)
    const w: V = [part.n[1] * u[2] - part.n[2] * u[1], part.n[2] * u[0] - part.n[0] * u[2], part.n[0] * u[1] - part.n[1] * u[0]]
    const pts = hull([-1.5, 1.5].flatMap((h) => RING.map((q) => flat(go(part.at, [u, q[0] * part.r], [w, q[1] * part.r], [part.n, h])))))
    return { shape: { ...base, d: `${path(pts)}Z`, depth: dot(part.at, x.to) + (part.bias ?? 0), ...(part.ring ? { line: 2.6 } : {}) }, points: pts }
  }
  const depth = part.at.reduce((s, p) => s + dot(p, x.to), 0) / part.at.length + (part.bias ?? 0)
  if (part.k === 'line') { const pts = part.at.map(flat); return { shape: { ...base, d: path(pts), line: part.w, depth }, points: pts } }
  const pts = hull(part.at.flatMap((p, i) => { const c = flat(p), r = part.r[i] ?? part.r[0]!; return RING.map((q): P2 => [c[0] + q[0] * r, c[1] + q[1] * r]) }))
  return { shape: { ...base, d: `${path(pts)}Z`, depth }, points: pts }
}

// Equipment pieces
type Opt = Partial<Base>
export const rod = (a: V, b: V, r: number, c: Paint = 'steel', o: Opt = {}): Part => ({ k: 'blob', at: [a, b], r: [r, r], c, ...o })
export const cable = (...at: V[]): Part => ({ k: 'line', at, w: 1.3, c: 'cable' })
/** A box, tilted by `deg` around the side to side axis */
export function box(at: V, [w, h, d]: V, deg = 0, c: Paint = 'pad', o: Opt = {}): Part {
  const ex: V = [cos(deg), sin(deg), 0], ey: V = [-sin(deg), cos(deg), 0], r = 1.2
  const pts = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => add(go(at, [ex, i * (w / 2 - r)], [ey, j * (h / 2 - r)]), [0, 0, k * (d / 2 - r)]))))
  return { k: 'blob', at: pts, r: pts.map(() => r), c, ...o }
}
export function barbell(at: V, plate = 17, half = 62): Part[] {
  const [x, y] = at
  return [rod([x, y, -half - 6], [x, y, half + 6], 1.3, 'steel'), { k: 'disc', at: [x, y, -half], n: [0, 0, 1], r: plate, c: 'dark' }, { k: 'disc', at: [x, y, half], n: [0, 0, 1], r: plate - 1.3, c: 'dark', ring: true, fade: 0.75 }]
}
export function dumbbell(at: V, n: V): Part[] {
  return [rod(go(at, [n, -7]), go(at, [n, 7]), 1.4, 'steel', { bias: 5 }), ...[-9, 9].map((k): Part => ({ k: 'blob', at: [go(at, [n, k - 2.5]), go(at, [n, k + 2.5])], r: [4.6, 4.6], c: 'dark', bias: 5 }))]
}

export type Region = 'quads' | 'hams' | 'glutes' | 'calves' | 'inner' | 'lats' | 'mid' | 'low'
/** Muscles to colour: 1 is main, below 1 is helping */
export interface Hit { muscle: Muscle; region?: Region; power: number }

export function bodyParts(b: Body, hits: Hit[], cam: Camera): Part[] {
  const { to } = axes(cam), out: Part[] = []
  const blob = (at: V[], r: number[], c: Paint, bias = 0, soft = false) => out.push({ k: 'blob', at, r, c, bias, soft })
  const near = to[2], shade = (s: number): Paint => (s * near < -0.3 ? 'far' : 'body')
  const S = b.side
  blob([go(b.hip, [S, -6]), go(b.hip, [S, 6]), go(b.waist, [S, -5]), go(b.waist, [S, 5])], [9.5, 9.5, 8.5, 8.5], 'body')
  blob([go(b.waist, [S, -5]), go(b.waist, [S, 5]), go(b.chest, [S, -9]), go(b.chest, [S, 9]), go(b.chest, [b.up, 9], [S, -13]), go(b.chest, [b.up, 9], [S, 13])], [8.5, 8.5, 10, 10, 6, 6], 'body', 0.2)
  blob([b.neck, b.head], [5, 5], 'body')
  const crown = mul(go(b.head, [b.neck, -1]), 1 / 17), face = go(b.front, [crown, -dot(b.front, crown)])
  blob([b.head, go(b.head, [crown, 3]), go(b.head, [face, 11], [crown, -1])], [9, 9.5, 1.4], 'body', 1)
  for (const [s, a, g] of [[1, b.r, b.legR], [-1, b.l, b.legL]] as const) {
    const c = shade(s)
    blob([a.sh, a.el], [6.2, 4.8], c); blob([a.el, a.wr], [4.8, 3.4], c); blob([a.wr, a.grip], [3.4, 4], c, 4)
    blob([g.hip, g.knee], [9, 6.2], c); blob([g.knee, g.ankle], [6.2, 4], c); blob([g.heel, g.ball, g.toe, g.ankle], [3.4, 3, 2.4, 3.8], c)
  }
  const mean = (l: V[]) => l.reduce((x, p) => x + dot(p, to), 0) / l.length
  /** Paint a muscle on the surface: behind the bone if that side faces away */
  const mark = (h: Hit, bone: V[], at: V[], r: number[], facing: V, lift = 0.4) => {
    const hidden = dot(facing, to) < -0.45
    blob(at, r, h.muscle, mean(bone) - mean(at) + (hidden ? -0.4 : lift), h.power < 1)
  }
  const torsoLow = [b.hip, b.waist], torsoHigh = [b.waist, b.waist, b.chest, b.chest, go(b.chest, [b.up, 9]), go(b.chest, [b.up, 9])]
  const torsoFront = mean(torsoLow) > mean(torsoHigh) ? torsoLow : torsoHigh
  const back = mul(b.front, -1), lowBack = mul(b.lowFront, -1)
  for (const h of hits) {
    if (h.muscle === 'abs') mark(h, torsoFront, [go(b.hip, [b.lowFront, 5], [b.lowUp, 5]), go(b.waist, [b.lowFront, 5]), go(b.waist, [b.front, 5], [b.up, 9])], [4.6, 5.8, 5.8], b.lowFront, 0.6)
    if (h.region === 'low') mark(h, torsoLow, [go(b.hip, [lowBack, 5], [b.lowUp, 4]), go(b.waist, [lowBack, 5])], [4.5, 4.5], lowBack, 0.6)
    for (const [s, a, g] of [[1, b.r, b.legR], [-1, b.l, b.legL]] as const) {
      const u = mul(go(a.el, [a.sh, -1]), 1 / 29), th = mul(go(g.knee, [g.hip, -1]), 1 / 42), sh = mul(go(g.ankle, [g.knee, -1]), 1 / 41), arm = [a.sh, a.el]
      if (h.muscle === 'biceps') mark(h, arm, [go(a.sh, [u, 9], [a.a, 2.2]), go(a.sh, [u, 21], [a.a, 2.2])], [3.8, 3.6], a.a)
      if (h.muscle === 'triceps') mark(h, arm, [go(a.sh, [u, 8], [a.a, -2.4]), go(a.sh, [u, 22], [a.a, -2])], [3.9, 3.4], mul(a.a, -1))
      if (h.muscle === 'forearms') mark(h, [a.el, a.wr], [go(a.el, [a.f, 4]), go(a.el, [a.f, 17])], [4.2, 3.3], a.n)
      if (h.muscle === 'shoulders') mark(h, arm, [go(a.sh, [S, s], [b.up, 0.5]), go(a.sh, [u, 7], [S, s * 0.8])], [6.4, 4.4], mul(S, s), 0.7)
      if (h.muscle === 'chest') mark(h, torsoHigh, [go(b.chest, [b.front, 5.5], [S, s * 4.5]), go(b.chest, [b.front, 4], [S, s * 11], [b.up, 4])], [5.6, 4.4], b.front, 0.8)
      if (h.region === 'lats') mark(h, torsoHigh, [go(b.chest, [back, 3.5], [S, s * 11], [b.up, 3]), go(b.waist, [back, 4.5], [S, s * 5])], [5.4, 3.6], go(back, [S, s * 0.8]), 0.8)
      if (h.region === 'mid') mark(h, torsoHigh, [go(b.chest, [back, 5.5], [S, s * 4], [b.up, 5]), go(b.chest, [back, 5], [S, s * 6], [b.up, -7])], [5, 4.2], back, 0.8)
      if (h.region === 'glutes') mark(h, [g.hip, g.knee], [go(g.hip, [g.a, -4], [th, -2]), go(g.hip, [g.a, -4], [th, 5])], [7, 6], mul(g.a, -1), 0.7)
      if (h.region === 'quads') mark(h, [g.hip, g.knee], [go(g.hip, [th, 7], [g.a, 3]), go(g.hip, [th, 36], [g.a, 1.8])], [5.8, 4.4], g.a)
      if (h.region === 'hams') mark(h, [g.hip, g.knee], [go(g.hip, [th, 12], [g.a, -3]), go(g.hip, [th, 36], [g.a, -2])], [5.2, 4], mul(g.a, -1))
      if (h.region === 'inner') mark(h, [g.hip, g.knee], [go(g.hip, [th, 8], [g.m, 3]), go(g.hip, [th, 34], [g.m, 2.4])], [5.4, 3.8], g.m)
      if (h.region === 'calves') { const cb = calfBack(g); mark(h, [g.knee, g.ankle], [go(g.knee, [sh, 7], [cb, 2.4]), go(g.knee, [sh, 22], [cb, 1.6])], [4.8, 3.4], cb) }
    }
  }
  return out
}
/** Direction the calf faces: away from the toes */
function calfBack(g: LegJoints): V {
  const s = mul(go(g.ankle, [g.knee, -1]), 1 / 41), t = go(g.heel, [g.toe, -1]), k = dot(t, s), v = go(t, [s, -k]), l = Math.hypot(...v)
  return l < 1e-6 ? mul(g.a, -1) : mul(v, 1 / l)
}
