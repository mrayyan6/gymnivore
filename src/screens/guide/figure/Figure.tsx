import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'
import type { Exercise } from '@/data/exercises'
import { IconButton } from '@/ui/kit'
import type { Muscle } from '@/data/types'
import { buildFigure, type FigureSpec } from './custom'
import { FIGURES } from './figures'
import { cutout, forget, frame, hasFigure, scene, type Side, trace } from './scene'
import { clock, period } from './time'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)')
const useCalm = () => useSyncExternalStore((f) => { const m = calm(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => calm().matches)

const COLOUR: Record<string, string> = { body: 'var(--fig-body)', far: 'var(--fig-far)', pad: 'var(--fig-pad)', steel: 'var(--fig-steel)', dark: 'var(--fig-dark)', cable: 'var(--fig-steel)' }

/** Muscles that only help are mixed with the body colour */
const paint = (c: string, soft: boolean) => COLOUR[c] ?? (soft ? `color-mix(in srgb, var(--${c}) 50%, var(--fig-body))` : `var(--${c})`)

export function Still({ exercise, t, side = 1, path = true, small = false, className = '' }: { exercise: Exercise; t: number; side?: Side; path?: boolean; /** Cut out, without the floor */ small?: boolean; className?: string }) {
  const { shapes, floor } = scene(exercise, t, side)
  const f = small ? cutout(exercise) : frame(exercise)
  const line = useMemo(() => {
    const p = trace(exercise), end = p.at(-1), before = p.at(-3)
    if (!end || !before) return null
    const a = Math.atan2(end[1] - before[1], end[0] - before[0]), wing = (d: number) => `${(end[0] - 6 * Math.cos(a + d)).toFixed(1)} ${(end[1] - 6 * Math.sin(a + d)).toFixed(1)}`
    return { d: `M${p.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')}`, head: `M${wing(0.5)}L${end[0].toFixed(1)} ${end[1].toFixed(1)}L${wing(-0.5)}` }
  }, [exercise])
  return (
    <svg viewBox={`${f.x} ${f.y} ${f.w} ${f.h}`} className={`block w-full ${className}`} aria-hidden="true">
      {!small && <rect x={f.x} y={floor} width={f.w} height={Math.max(0, f.y + f.h - floor)} style={{ fill: 'var(--fig-floor)' }} />}
      {shapes.map((s, i) => s.line
        ? <path key={i} d={s.d} opacity={s.fade} style={{ fill: 'none', stroke: paint(s.c, s.soft), strokeWidth: s.line, strokeLinecap: 'round' }} />
        : <path key={i} d={s.d} opacity={s.fade} style={{ fill: paint(s.c, s.soft), stroke: 'var(--sunk)', strokeWidth: COLOUR[s.c] ? 0.9 : 0, strokeLinejoin: 'round' }} />)}
      {path && line && <g style={{ fill: 'none', stroke: 'var(--ink)', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }} opacity={0.6}><path d={line.d} strokeDasharray="0.1 4.5" /><path d={line.head} /></g>}
    </svg>
  )
}

function Moving({ exercise, playing }: { exercise: Exercise; playing: boolean }) {
  const fig = FIGURES[exercise.id]!
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!playing || fig.hold) return
    let id = 0, last: number | null = null
    const tick = (at: number) => { const step = last === null ? 0 : Math.min(100, at - last); last = at; setNow((n) => (n + step) % (2 * period(fig))); id = requestAnimationFrame(tick) }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, fig])
  const { t, cue, side } = clock(fig, now)
  return <><Still exercise={exercise} t={t} side={side} /><p aria-hidden="true" className="px-3 pb-3 pr-14 font-semibold">{cue}</p></>
}

/** A looping drawing of the exercise. With reduced motion it shows the start and the end next to each other. */
export function Figure({ exercise }: { exercise: Exercise }) {
  const [playing, setPlaying] = useState(true)
  const still = useCalm()
  if (!hasFigure(exercise.id)) return null
  const fig = FIGURES[exercise.id]!
  const label = fig.hold ? `Drawing of the ${exercise.name.toLowerCase()} position` : `Drawing of ${exercise.name.toLowerCase()}. ${fig.cues[0]}, then ${fig.cues[1].toLowerCase()}.`
  return (
    <figure>
      <div className="relative overflow-hidden rounded-xl bg-sunk">
        <div role="img" aria-label={label}>
          {still && !fig.hold ? (
            <div className="grid grid-cols-2 gap-px bg-line">{([['Start', 0], [fig.cues[0], 1]] as const).map(([text, t]) => <div key={t} className="bg-sunk"><Still exercise={exercise} t={t} /><p aria-hidden="true" className="px-3 pb-2 text-sm font-semibold">{text}</p></div>)}</div>
          ) : <Moving exercise={exercise} playing={playing} />}
        </div>
        {!still && !fig.hold && <div className="absolute right-1 bottom-0"><IconButton label={playing ? 'Pause the drawing' : 'Play the drawing'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={18} /> : <Play size={18} />}</IconButton></div>}
      </div>
      {fig.note && <figcaption className="mt-2 text-sm text-soft">{fig.note}</figcaption>}
    </figure>
  )
}

/** A small still picture of the exercise, for lists and cards */
export const Thumb = ({ exercise, className }: { exercise: Exercise; className: string }) => (hasFigure(exercise.id) ? <Still exercise={exercise} t={0.7} path={false} small className={className} /> : null)

/** The moving drawing of an exercise that is still being made */
export function Preview({ exercise, spec }: { exercise: Exercise; spec: FigureSpec }) {
  const [main] = Object.entries(exercise.works).find(([, n]) => n === 1) ?? ['legs']
  // Registered under its own id, so a changed movement is drawn again from the start.
  const id = `preview_${JSON.stringify(spec)}${main}`
  if (!hasFigure(id)) { for (const old of Object.keys(FIGURES)) if (old.startsWith('preview_')) { delete FIGURES[old]; forget(old) } FIGURES[id] = buildFigure(spec, main as Muscle) }
  const shown = useMemo(() => ({ ...exercise, id }), [exercise, id])
  return <Figure key={id} exercise={shown} />
}
