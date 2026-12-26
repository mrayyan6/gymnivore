import type { Fig } from './figures'
import type { Side } from './scene'

const HOLD = 700, FAST = 1100, SLOW = 2000
const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2
const ways = (fig: Fig) => (fig.lower || fig.alternate ? [SLOW, FAST] : [FAST, SLOW]) as [number, number]
/** Length of one rep in milliseconds */
export const period = (_: Fig) => 2 * HOLD + SLOW + FAST

/** Where the movement is after `ms`. The lowering part is slower, like in the gym. */
export function clock(fig: Fig, ms: number): { t: number; cue: string; side: Side } {
  const all = period(fig), [out, back] = ways(fig), side: Side = fig.alternate && Math.floor(ms / all) % 2 ? -1 : 1
  if (fig.hold) return { t: 0, cue: fig.cues[0], side }
  const m = ms % all
  if (m < HOLD) return { t: 0, cue: 'Start', side }
  if (m < HOLD + out) return { t: ease((m - HOLD) / out), cue: fig.cues[0], side }
  if (m < 2 * HOLD + out) return { t: 1, cue: fig.cues[0], side }
  return { t: 1 - ease((m - 2 * HOLD - out) / back), cue: fig.cues[1], side }
}
