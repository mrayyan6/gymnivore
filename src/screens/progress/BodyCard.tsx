import { useState, type FormEvent } from 'react'
import type { BodyLog, UserSettings } from '@/data/types'
import { addDays, today } from '@/lib/dates'
import { Button, Card, cx, Field, Notice } from '@/ui/kit'
import { bodyPoints, bodyTrend, LIMITS, readMeasure, saveBody, trendText, withAverage, type Measure } from './body'
import { Choice } from './Choice'
import { round, splitAtBreaks } from './data'
import { shortDate } from './scale'
import { TrendChart } from './TrendChart'

export const WEIGHT_INPUT = 'body-weight-today'
const TONE = { soft: 'text-soft', good: 'text-good', warn: 'text-warn' }
const DAYS_SHOWN = 90

export function BodyCard({ logs, goal }: { logs: BodyLog[]; goal: UserSettings['goal_mode'] }) {
  return (
    <Card>
      <BodyForm logs={logs} />
      <BodyTrend logs={logs} goal={goal} />
    </Card>
  )
}

function BodyForm({ logs }: { logs: BodyLog[] }) {
  const date = today(), saved = logs.find((l) => l.local_date === date)
  const [typed, setTyped] = useState<Partial<Record<Measure, string>>>({})
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null)
  const text = (m: Measure) => typed[m] ?? String(saved?.[m] ?? '')
  const field = (m: Measure) => {
    const last = bodyPoints(logs, m).findLast((p) => p.date < date)
    return { inputMode: 'decimal' as const, autoComplete: 'off', value: text(m), className: 'font-num text-2xl font-semibold tabular-nums', hint: last && `Last: ${last.value} on ${shortDate(last.date, date)}`,
      onChange: (e: { target: { value: string } }) => { setTyped({ ...typed, [m]: e.target.value }); setMessage(null) } }
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const weight_kg = readMeasure(text('weight_kg'), 'weight_kg'), waist_cm = readMeasure(text('waist_cm'), 'waist_cm')
    if (typeof weight_kg === 'string' || typeof waist_cm === 'string') return setMessage({ tone: 'bad', text: [weight_kg, waist_cm].filter((v) => typeof v === 'string').join(' ') })
    try { await saveBody(date, { weight_kg, waist_cm }); setTyped({}); setMessage({ tone: 'good', text: weight_kg == null && waist_cm == null ? 'Entry for today removed.' : 'Saved for today.' }) }
    catch { setMessage({ tone: 'bad', text: 'Could not save on this device. Try again.' }) }
  }
  return (
    <form onSubmit={(e) => void submit(e)}>
      <div className="grid grid-cols-2 gap-3">
        <Field id={WEIGHT_INPUT} label="Weight (kg)" {...field('weight_kg')} />
        <Field label="Waist (cm)" {...field('waist_cm')} />
      </div>
      <Button look="main" type="submit" className="mt-3 w-full" disabled={!Object.keys(typed).length}>{saved ? 'Update today' : 'Save for today'}</Button>
      {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
    </form>
  )
}

function BodyTrend({ logs, goal }: { logs: BodyLog[]; goal: UserSettings['goal_mode'] }) {
  const [chosen, setChosen] = useState<Measure>('weight_kg')
  const available = (Object.keys(LIMITS) as Measure[]).filter((m) => bodyPoints(logs, m).length)
  const measure = available.includes(chosen) ? chosen : available[0]
  if (!measure) return <p className="mt-4 text-soft">Add your weight a few mornings a week. The chart and your weekly change show up here.</p>
  const { label, unit } = LIMITS[measure], now = today(), points = bodyPoints(logs, measure)
  const trend = trendText(bodyTrend(points, now), measure, goal)
  const averaged = withAverage(points), from = addDays(points[points.length - 1].date, -DAYS_SHOWN), shown = averaged.filter((p) => p.date > from)
  return (
    <div className="mt-5 border-t border-line pt-4">
      {available.length > 1 && <Choice label="What to show" value={measure} onChange={setChosen} options={available.map((id) => ({ id, label: LIMITS[id].label }))} />}
      <TrendChart key={measure} label={`${label}, 7 day average`} rawLabel="That day" unit={unit} points={shown} colour="text-accent" minSpan={2} />
      <ul className="mt-1 flex flex-wrap gap-x-5 text-sm text-soft">
        <li className="inline-flex items-center gap-2"><span aria-hidden className="h-0.5 w-4 bg-accent" />7 day average</li>
        <li className="inline-flex items-center gap-2"><span aria-hidden className="size-1.5 rounded-full bg-soft opacity-60" />Each entry</li>
      </ul>
      <p className={cx('mt-3', TONE[trend.tone])}>{trend.text}</p>
      <p className="text-sm text-soft">
        {averaged.length > shown.length && `Showing the last ${DAYS_SHOWN} days. `}{splitAtBreaks(shown).length > 1 && 'Gaps in the line are breaks of more than 28 days.'}
      </p>
      <details className="mt-1">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">Show as a table</summary>
        <table className="w-full text-left">
          <thead className="text-sm text-soft"><tr><th className="py-1 font-medium">Date</th><th className="py-1 text-right font-medium">Entry ({unit})</th><th className="py-1 text-right font-medium">Average ({unit})</th></tr></thead>
          <tbody className="font-num text-lg tabular-nums">{shown.toReversed().map((p) => <tr key={p.date} className="border-t border-line"><td className="py-1.5">{shortDate(p.date, now)}</td><td className="py-1.5 text-right">{p.raw}</td><td className="py-1.5 text-right">{round(p.value)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  )
}
