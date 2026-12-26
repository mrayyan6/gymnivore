import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { today } from '@/lib/dates'
import { cx } from '@/ui/kit'
import { round, splitAtBreaks, type Point } from './data'
import { datePositions, nearest, niceTicks, shortDate, yRange } from './scale'

export interface ChartPoint extends Point { /** A single measurement drawn as a dot, when the line is an average */ raw?: number }
interface Props {
  /** What the line shows, for the reading above the chart and for screen readers */
  label: string
  unit: string
  points: ChartPoint[]
  /** A text colour class, used for the line */
  colour: string
  /** The smallest height of the value axis, so tiny changes do not look big */
  minSpan: number
  rawLabel?: string
}
const HEIGHT = 190, LEFT = 38, RIGHT = 10, TOP = 10, BOTTOM = 26
const path = (xy: [number, number][]) => xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [])
  return [ref, width] as const
}

/** A line over time. Touch, drag or use the arrow keys to read a value. */
export function TrendChart({ label, unit, points, colour, minSpan, rawLabel }: Props) {
  const [ref, width] = useWidth()
  const [picked, setPicked] = useState<number | null>(null)
  const now = today(), last = points.length - 1, at = Math.min(picked ?? last, last), point = points[at]
  const range = yRange(points.flatMap((p) => (p.raw == null ? [p.value] : [p.value, p.raw])), minSpan)
  const positions = datePositions(points.map((p) => p.date))
  const x = (i: number) => LEFT + positions[i] * (width - LEFT - RIGHT)
  const y = (v: number) => TOP + (1 - (v - range[0]) / (range[1] - range[0])) * (HEIGHT - TOP - BOTTOM)
  const runs = splitAtBreaks(points.map((p, i) => ({ ...p, i })))
  const value = round(point.value, point.raw == null ? 2 : 1), reading = `${value} ${unit}`, raw = point.raw == null ? '' : `${rawLabel} ${point.raw} ${unit}`

  const pick = (e: PointerEvent<HTMLDivElement>) => setPicked(nearest(positions, (e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT)))
  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: last }[e.key]
    if (to == null) return
    e.preventDefault(); setPicked(Math.min(last, Math.max(0, to)))
  }

  return (
    <div>
      <div className="mb-1 flex items-end justify-between gap-3">
        <p><span className="block text-sm text-soft">{label}</span><span className="font-num text-3xl leading-none font-semibold tabular-nums">{value}</span> <span className="text-soft">{unit}</span></p>
        <p className="text-right text-sm text-soft">{raw && <span className="block">{raw}</span>}{shortDate(point.date, now)}</p>
      </div>
      <div ref={ref} role="slider" tabIndex={0} aria-label={`${label}, by date`} aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={[shortDate(point.date, now), reading, raw].filter(Boolean).join(', ')}
        className="touch-pan-y select-none" style={{ height: HEIGHT }} onKeyDown={onKeyDown} onPointerDown={pick} onPointerMove={pick} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }}>
        {width > 0 && (
          <svg aria-hidden width={width} height={HEIGHT} className="block font-num text-sm tabular-nums">
            {niceTicks(range).map((t) => (
              <g key={t}><line x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} className="stroke-line" /><text x={LEFT - 8} y={y(t)} dy="0.35em" textAnchor="end" className="fill-soft">{t}</text></g>
            ))}
            {last === 0 ? <text x={x(0)} y={HEIGHT - 6} textAnchor="middle" className="fill-soft">{shortDate(points[0].date, now)}</text> : (
              <><text x={LEFT} y={HEIGHT - 6} className="fill-soft">{shortDate(points[0].date, now)}</text><text x={width - RIGHT} y={HEIGHT - 6} textAnchor="end" className="fill-soft">{shortDate(points[last].date, now)}</text></>
            )}
            {picked != null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={HEIGHT - BOTTOM} className="stroke-soft" />}
            {points.map((p, i) => p.raw != null && <circle key={p.date} cx={x(i)} cy={y(p.raw)} r={3} className="fill-soft opacity-60" />)}
            <g className={cx(colour, 'stroke-current')}>
              {runs.map((run) => run.length > 1 && <path key={run[0].date} d={path(run.map((p) => [x(p.i), y(p.value)]))} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
            </g>
            <g className={cx(colour, 'fill-current')}>
              {runs.map((run) => run.length === 1 && <circle key={run[0].date} cx={x(run[0].i)} cy={y(run[0].value)} r={4} />)}
              <circle cx={x(at)} cy={y(point.value)} r={5} strokeWidth={2} className="stroke-card" />
            </g>
          </svg>
        )}
      </div>
    </div>
  )
}

/** A tiny line without numbers. The row it sits in says the same in words. */
export function Sparkline({ points, colour }: { points: Point[]; colour: string }) {
  const W = 56, H = 28, shown = points.slice(-12), values = shown.map((p) => p.value)
  const range = yRange(values, Math.max(...values) * 0.15 || 1), positions = datePositions(shown.map((p) => p.date))
  const xy = shown.map((p, i) => ({ date: p.date, at: [4 + positions[i] * (W - 8), 3 + (1 - (p.value - range[0]) / (range[1] - range[0])) * (H - 6)] as [number, number] }))
  const end = xy[xy.length - 1].at
  return (
    <svg aria-hidden width={W} height={H} className={cx('shrink-0', colour)}>
      {splitAtBreaks(xy).map((run) => (run.length > 1 ? <path key={run[0].date} d={path(run.map((p) => p.at))} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /> : <circle key={run[0].date} cx={run[0].at[0]} cy={run[0].at[1]} r={2} fill="currentColor" />))}
      <circle cx={end[0]} cy={end[1]} r={3} fill="currentColor" />
    </svg>
  )
}
