import type { Exercise } from '@/data/exercises'
import type { Muscle } from '@/data/types'
import { bodyParts, type Hit, project, type Shape, toShape } from './draw'
import { FIGURES } from './figures'
import { solve, type V } from './rig'

export type Side = 1 | -1
export interface Frame { x: number; y: number; w: number; h: number }
export interface Scene { shapes: Shape[]; floor: number }
export const RATIO = 1.55

export const hasFigure = (id: string) => Object.hasOwn(FIGURES, id)

export function hits(ex: Exercise): Hit[] {
  const fig = FIGURES[ex.id]!
  return (Object.entries(ex.works) as [Muscle, number][]).sort((a, b) => a[1] - b[1]).flatMap(([muscle, power]): Hit[] => {
    const regions = muscle === 'legs' ? (fig.legs ?? ['quads']) : muscle === 'back' ? (fig.back ?? ['lats']) : null
    return regions ? regions.map((region) => ({ muscle, region, power })) : [{ muscle, power }]
  })
}

function parts(ex: Exercise, t: number, side: Side) {
  const fig = FIGURES[ex.id]!, body = solve(fig.at(t, side))
  return [...bodyParts(body, hits(ex), fig.view), ...(fig.gear?.(body, t) ?? [])]
}

export function scene(ex: Exercise, t: number, side: Side = 1): Scene {
  const cam = FIGURES[ex.id]!.view
  return { shapes: parts(ex, t, side).map((p) => toShape(p, cam).shape).sort((a, b) => a.depth - b.depth), floor: project([0, 0, -70], cam)[1] }
}

const STEPS = [0, 0.25, 0.5, 0.75, 1]
const frames = new Map<string, Frame>(), cuts = new Map<string, Frame>()
function bounds(ex: Exercise, times: number[]) {
  const fig = FIGURES[ex.id]!
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const side of fig.alternate ? [1, -1] as const : [1] as const) for (const t of times) for (const p of parts(ex, t, side)) {
    if (p.loose) continue
    for (const [x, y] of toShape(p, fig.view).points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  }
  return { x0, x1, y0, y1 }
}
/** For a drawing that was changed */
export const forget = (id: string) => { frames.delete(id); cuts.delete(id) }
/** One picture size that fits the whole movement */
export function frame(ex: Exercise): Frame {
  const known = frames.get(ex.id)
  if (known) return known
  const fig = FIGURES[ex.id]!
  let box: Frame
  if (fig.zoom) {
    const [x, y] = project(fig.zoom.at, fig.view), h = fig.zoom.size, w = h * RATIO
    box = { x: x - w / 2, y: y - h / 2, w, h }
  } else {
    const { x0, x1, y0, y1 } = bounds(ex, STEPS)
    const pad = 7, h = Math.max(y1 - y0 + 2 * pad, (x1 - x0 + 2 * pad) / RATIO, 118), w = h * RATIO
    box = { x: (x0 + x1 - w) / 2, y: y1 + pad - h, w, h }
  }
  frames.set(ex.id, box)
  return box
}

/** Only the figure and its equipment, for small pictures */
export function cutout(ex: Exercise): Frame {
  const known = cuts.get(ex.id)
  if (known) return known
  const fig = FIGURES[ex.id]!, b = bounds(ex, [0, 1])
  const box = fig.zoom ? frame(ex) : { x: b.x0 - 3, y: b.y0 - 3, w: b.x1 - b.x0 + 6, h: b.y1 - b.y0 + 6 }
  cuts.set(ex.id, box)
  return box
}

/** The path one point makes from start to end, as flat points */
export function trace(ex: Exercise): [number, number][] {
  const fig = FIGURES[ex.id]!
  if (fig.hold) return []
  const at = fig.trace ?? ((b): V => b.r.grip)
  return Array.from({ length: 21 }, (_, i) => project(at(solve(fig.at(i / 20, 1))), fig.view))
}
